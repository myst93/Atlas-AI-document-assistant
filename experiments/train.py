"""Fit a binary relevance scorer and export a merged CrossEncoder directory."""

import argparse
import json
from pathlib import Path

import torch
from peft import LoraConfig, TaskType, get_peft_model
from transformers import AutoModelForSequenceClassification, AutoTokenizer, set_seed

from backend.src.retrieval import DEFAULT_MODEL


def train(data, output, model=DEFAULT_MODEL, epochs=1, batch_size=4):
    rows = [json.loads(line) for line in data.read_text().splitlines() if line.strip()]
    if {row["label"] for row in rows} != {0, 1}:
        raise ValueError("Include both relevant (1) and irrelevant (0) pairs")
    set_seed(42)
    tokenizer = AutoTokenizer.from_pretrained(model)
    base = AutoModelForSequenceClassification.from_pretrained(model)
    if base.config.num_labels != 1:
        raise ValueError("Expected a single-logit BERT reranker")
    config = LoraConfig(
        task_type=TaskType.SEQ_CLS,
        target_modules=["query", "value"],
        r=8,
        lora_alpha=16,
        lora_dropout=0.05,
    )
    device = "cuda" if torch.cuda.is_available() else "cpu"
    net = get_peft_model(base, config).to(device)
    net.train()
    net.print_trainable_parameters()
    optimizer = torch.optim.AdamW(
        (p for p in net.parameters() if p.requires_grad), lr=2e-4
    )
    for epoch in range(epochs):
        total = 0.0
        for batch in torch.utils.data.DataLoader(
            rows, batch_size=batch_size, shuffle=True
        ):
            inputs = tokenizer(
                batch["query"],
                batch["passage"],
                padding=True,
                truncation=True,
                max_length=512,
                return_tensors="pt",
            ).to(device)
            logits = net(**inputs).logits.flatten()
            loss = torch.nn.functional.binary_cross_entropy_with_logits(
                logits, batch["label"].float().to(device)
            )
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            total += loss.item() * len(logits)
        print(f"epoch {epoch + 1} loss {total / len(rows):.4f}")
    net.save_pretrained(output / "adapter")
    net.merge_and_unload().save_pretrained(output / "merged")
    tokenizer.save_pretrained(output / "merged")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("data", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--epochs", type=int, default=1)
    args = parser.parse_args()
    if args.epochs < 1 or args.output.exists():
        parser.error("Use positive epochs and a new output directory")
    train(args.data, args.output, epochs=args.epochs)
