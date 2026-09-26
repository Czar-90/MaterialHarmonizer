"""
fine_tune_bge.py

A Colab-ready script to fine-tune `BAAI/bge-small-en-v1.5` on your specific material domain.
This uses MultipleNegativesRankingLoss, which is highly effective when you have 
(anchor, positive, negative) triplets.

Instructions for Google Colab:
1. Upload this script and your training data (train_pairs.json) to Colab.
2. Install dependencies:
   !pip install sentence-transformers datasets
3. Run the script:
   !python fine_tune_bge.py
4. Download the resulting `fine_tuned_bge/` folder and use it in EngineConfig.
"""

import json
import torch
from sentence_transformers import SentenceTransformer, InputExample, losses
from torch.utils.data import DataLoader
import argparse

def load_data(file_path):
    """
    Expected JSON format:
    [
      {
        "anchor": "Steel Pipe Seamless 50mm",
        "positive": "Seamless Steel Pipe 50 millimeter",
        "negative": "Steel Plate 50mm thickness"  // Hard negative (similar text, different meaning)
      },
      ...
    ]
    """
    with open(file_path, 'r') as f:
        data = json.load(f)
    
    examples = []
    for item in data:
        # For MultipleNegativesRankingLoss, we need [anchor, positive, negative]
        examples.append(InputExample(texts=[item['anchor'], item['positive'], item['negative']]))
    return examples

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', type=str, default='train_pairs.json', help='Path to training data')
    parser.add_argument('--epochs', type=int, default=3, help='Number of epochs')
    parser.add_argument('--batch_size', type=int, default=16, help='Batch size')
    parser.add_argument('--model_name', type=str, default='BAAI/bge-small-en-v1.5', help='Base model')
    parser.add_argument('--output', type=str, default='fine_tuned_bge', help='Output directory')
    args = parser.parse_args()

    print(f"Loading base model: {args.model_name}")
    model = SentenceTransformer(args.model_name)

    print(f"Loading training data from {args.data}...")
    try:
        train_examples = load_data(args.data)
    except FileNotFoundError:
        print(f"ERROR: Training data file '{args.data}' not found.")
        print("Please create a JSON file with 'anchor', 'positive', and 'negative' text fields.")
        return

    train_dataloader = DataLoader(train_examples, shuffle=True, batch_size=args.batch_size)
    
    # MultipleNegativesRankingLoss is the standard for training modern embedding models
    # It pushes positive pairs together while pushing negative pairs apart.
    train_loss = losses.MultipleNegativesRankingLoss(model)

    print(f"Starting training for {args.epochs} epochs...")
    model.fit(
        train_objectives=[(train_dataloader, train_loss)],
        epochs=args.epochs,
        warmup_steps=100,
        show_progress_bar=True,
        output_path=args.output
    )

    print(f"\nTraining complete! Model saved to '{args.output}'")
    print("To use it in MatriX, set model_name='fine_tuned_bge' in EngineConfig.")

if __name__ == '__main__':
    main()
