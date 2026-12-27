import json

import torch
from torch import nn
from transformers import BertConfig, BertModel

from ringtrue.features import PADDING
from ringtrue.paths import LANGUAGE_MODEL, VOCABULARY, VOCABULARY_ROWS
from ringtrue.tricks import TRICKS


class TrickNetwork(nn.Module):
    def __init__(self, encoder: BertModel, drop: float = 0.2):
        super().__init__()
        width = encoder.config.hidden_size
        self.encoder = encoder
        self.drop = nn.Dropout(drop)
        self.focus = nn.Linear(width, len(TRICKS))
        self.decide = nn.Parameter(torch.randn(len(TRICKS), width) * 0.02)
        self.bias = nn.Parameter(torch.full((len(TRICKS),), -2.0))

    def forward(self, pieces: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        real = pieces != PADDING
        states = self.encoder(input_ids=pieces, attention_mask=real.long()).last_hidden_state
        hidden = (~real).unsqueeze(-1).to(states.dtype) * -1e4
        weights = torch.softmax(self.focus(torch.tanh(states)) + hidden, dim=1)
        found = torch.matmul(weights.transpose(1, 2), self.drop(states))
        return (found * self.decide).sum(-1) + self.bias, weights


def empty_encoder() -> BertModel:
    config = BertConfig.from_pretrained(LANGUAGE_MODEL)
    config.vocab_size = len(json.loads(VOCABULARY.read_text(encoding="utf-8"))["pieces"])
    config.pad_token_id = PADDING
    config._attn_implementation = "sdpa"
    return BertModel(config, add_pooling_layer=False)


def polish_encoder() -> BertModel:
    whole = BertModel.from_pretrained(LANGUAGE_MODEL, add_pooling_layer=False, dtype=torch.float32)
    rows = json.loads(VOCABULARY_ROWS.read_text(encoding="utf-8"))
    encoder, weights = empty_encoder(), whole.state_dict()
    weights["embeddings.word_embeddings.weight"] = weights["embeddings.word_embeddings.weight"][rows]
    encoder.load_state_dict(weights)
    return encoder
