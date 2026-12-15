from pathlib import Path
from unittest.mock import Mock

import pytest


def test_collect():
    pytest.importorskip("ragas")
    from experiments.evaluate import collect

    rag = Mock()
    rag.retrieve.return_value = [{"metadata": {"text": "source"}}]
    rag.stream_answer.return_value = iter(["o", "k"])
    sample = collect(rag, [{"question": "q", "reference": "ok"}], 1).samples[0]
    assert sample.response == "ok"
    assert sample.retrieved_contexts == ["source"]


def test_lora_roundtrip(tmp_path):
    pytest.importorskip("peft")
    from sentence_transformers import CrossEncoder
    from transformers import (
        BertConfig,
        BertForSequenceClassification,
        BertTokenizerFast,
    )

    from experiments.train import train

    vocab = tmp_path / "vocab.txt"
    vocab.write_text("[PAD]\n[UNK]\n[CLS]\n[SEP]\n[MASK]\natlas\n")
    BertTokenizerFast(vocab_file=str(vocab)).save_pretrained(tmp_path)
    config = BertConfig(
        vocab_size=6,
        hidden_size=16,
        num_hidden_layers=1,
        num_attention_heads=2,
        intermediate_size=32,
        num_labels=1,
    )
    BertForSequenceClassification(config).save_pretrained(tmp_path)
    out = tmp_path / "output"
    train(Path("experiments/train.jsonl"), out, str(tmp_path))
    assert (out / "adapter" / "adapter_config.json").exists()
    scorer = CrossEncoder(str(out / "merged"), max_length=512)
    assert len(scorer.predict([("atlas", "atlas")])) == 1
