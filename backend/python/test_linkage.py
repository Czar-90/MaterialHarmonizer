import numpy as np
from scipy.cluster.hierarchy import linkage, fcluster

# 3 items
n = 3
distances = np.ones(n * (n - 1) // 2, dtype=np.float32)
# A-B match (score 0.9)
distances[0] = 0.1
# B-C match (score 0.9)
distances[2] = 0.1
# A-C no match (score 0.0 -> dist 1.0)
distances[1] = 1.0

Z = linkage(distances, method='complete')
labels = fcluster(Z, 0.3, criterion='distance')
print(labels)
