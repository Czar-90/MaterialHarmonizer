const express = require('express');
const router = express.Router();
const memoryStore = require('../utils/memoryStore');

/**
 * POST /api/validate-match
 * Human approval workflow for clusters (v4 schema)
 * Expects: { clusterId, materialId (optional), action }
 * action: 'approve_cluster', 'reject_cluster', 'eject_member'
 */
router.post('/validate-match', async (req, res) => {
  const { clusterId, materialId, action, notes, approvedBy = 'reviewer' } = req.body;

  if (!clusterId || !action) {
    return res.status(400).json({ success: false, error: 'clusterId and action are required' });
  }

  const validActions = ['approve_cluster', 'reject_cluster', 'eject_member'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ success: false, error: `action must be one of: ${validActions.join(', ')}` });
  }

  try {
    const clusterIndex = memoryStore.clusters.findIndex(c => c.cluster_id === clusterId);
    if (clusterIndex === -1) {
      return res.status(404).json({ success: false, error: 'Cluster not found' });
    }

    let cluster = memoryStore.clusters[clusterIndex];

    if (action === 'approve_cluster') {
      cluster.status = 'approved';
      cluster.validation_notes = notes;
      cluster.approved_by = approvedBy;
    } 
    else if (action === 'reject_cluster') {
      // Dissolve the entire cluster and move members to singletons
      for (const member of cluster.members) {
        memoryStore.singletons.push({
          ...member,
          status: 'unmatched',
          ejected_from_cluster: cluster.cluster_id,
          ejection_reason: notes || 'cluster rejected by reviewer'
        });
      }
      // Remove the cluster
      memoryStore.clusters.splice(clusterIndex, 1);
      return res.json({ success: true, message: 'Cluster rejected and dissolved', dissolved: true });
    }
    else if (action === 'eject_member') {
      if (!materialId) return res.status(400).json({ success: false, error: 'materialId required for eject_member' });

      // Find the member to eject
      const memberIndex = cluster.members.findIndex(m => String(m.material_id) === String(materialId));
      if (memberIndex === -1) {
        return res.status(404).json({ success: false, error: 'Member not found in cluster' });
      }

      const ejectedMember = cluster.members.splice(memberIndex, 1)[0];
      
      // Save provenance for the ejected member
      const singleton = {
        ...ejectedMember,
        status: 'unmatched',
        ejected_from_cluster: cluster.cluster_id,
        ejection_reason: notes || 'manually ejected by reviewer'
      };
      
      // If the ejected member was part of the weakest pair, save that reason
      if (cluster.weakest_pair && (String(cluster.weakest_pair.material1_id) === String(materialId) || String(cluster.weakest_pair.material2_id) === String(materialId))) {
        singleton.ejection_reason = notes || `Ejected from weakest pair: ${cluster.weakest_pair.reason}`;
      }
      
      memoryStore.singletons.push(singleton);

      // If cluster has 1 member left, it dissolves
      if (cluster.members.length <= 1) {
        const lastMember = cluster.members[0];
        memoryStore.singletons.push({
          ...lastMember,
          status: 'unmatched',
          ejected_from_cluster: cluster.cluster_id,
          ejection_reason: 'cluster dissolved after ejection'
        });
        memoryStore.clusters.splice(clusterIndex, 1);
        return res.json({ success: true, message: 'Cluster dissolved', dissolved: true });
      }

      // Recompute stats for remaining cluster
      cluster.member_count = cluster.members.length;
      
      if (cluster.internal_scores && cluster.internal_scores.length > 0) {
        // Filter internal scores to only those between remaining members
        const remainingIds = cluster.members.map(m => String(m.material_id));
        const remainingScores = cluster.internal_scores.filter(s => 
          remainingIds.includes(String(s.m1)) && remainingIds.includes(String(s.m2))
        );
        
        if (remainingScores.length > 0) {
          let minScore = 1.0;
          let weakestPair = null;
          for (const s of remainingScores) {
            if (s.score < minScore) {
              minScore = s.score;
              weakestPair = {
                material1_id: s.m1,
                material2_id: s.m2,
                score: s.score,
                reason: s.reason
              };
            }
          }
          cluster.min_internal_score = Number(minScore.toFixed(4));
          cluster.weakest_pair = weakestPair;
          
          // Re-evaluate auto_merge threshold
          if (cluster.status === 'human_review' && minScore >= 0.90) {
            cluster.status = 'auto_merged';
            cluster.validation_notes = 'Auto-promoted to auto_merge after ejecting weakest link';
          }
        }
      }
    }

    return res.json({ success: true, message: `Action ${action} successful`, cluster });

  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
