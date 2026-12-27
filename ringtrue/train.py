import argparse
import random
import time

import torch
from torch import nn

from ringtrue.features import MASK
from ringtrue.listener import Listener, torch_scorer
from ringtrue.model import TrickNetwork, empty_encoder, polish_encoder
from ringtrue.paths import NETWORK
from ringtrue.phrases import Phrase, load_lessons, load_phrases
from ringtrue.samples import Mixer, load_heard, stack
from ringtrue.verdict import CALM, HANG_UP

START_SEED = 7

Lesson = list[Phrase]


def is_scam(lesson: Lesson) -> bool:
    return any(line.tricks - {"impersonation"} for line in lesson)


def turns_of(lessons: list[Lesson], count: int) -> list[list[int]]:
    chance = random.Random(START_SEED)
    order = sorted(range(len(lessons)), key=lambda place: (is_scam(lessons[place]), chance.random()))
    return [order[start::count] for start in range(count)]


def optimiser_for(network: TrickNetwork, chosen: argparse.Namespace) -> tuple[torch.optim.Optimizer, object]:
    network.encoder.embeddings.requires_grad_(False)
    lent = [weight for weight in network.encoder.parameters() if weight.requires_grad]
    own = [weight for name, weight in network.named_parameters() if not name.startswith("encoder.")]
    rates = [chosen.rate, chosen.head_rate]
    groups = [{"params": lent, "lr": rates[0]}, {"params": own, "lr": rates[1]}]
    optimiser = torch.optim.AdamW(groups, weight_decay=0.01)
    pace = torch.optim.lr_scheduler.OneCycleLR(optimiser, rates, total_steps=chosen.steps, pct_start=0.1)
    return optimiser, pace


def loss_of(logits: torch.Tensor, weights: torch.Tensor, marks: torch.Tensor) -> torch.Tensor:
    present = marks.amax(1)
    judged = ((marks.amin(1) >= 0) | (present > 0)).float()
    aimed = (weights.float() * marks.clamp(min=0)).sum(1).clamp(min=1e-6)
    guessed = nn.functional.binary_cross_entropy_with_logits(logits.float(), present, judged)
    return guessed - 0.05 * (present * aimed.log()).mean()


def learn(mixer: Mixer, chosen: argparse.Namespace, device: str) -> TrickNetwork:
    torch.manual_seed(START_SEED)
    network = TrickNetwork(polish_encoder()).to(device).train()
    optimiser, pace = optimiser_for(network, chosen)
    for _ in range(chosen.steps):
        batch = stack([mixer.sample() for _ in range(chosen.size)])
        pieces, marks = (torch.from_numpy(part).to(device) for part in batch)
        hidden = (torch.rand(pieces.shape, device=device) < chosen.blank) & (pieces > MASK)
        with torch.autocast(device, dtype=torch.bfloat16):
            logits, weights = network(pieces.masked_fill(hidden, MASK))
        loss = loss_of(logits, weights, marks)
        optimiser.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(network.parameters(), 1.0)
        optimiser.step()
        pace.step()
    return network.eval()


def average(networks: list[TrickNetwork]) -> TrickNetwork:
    states = [network.state_dict() for network in networks]
    networks[0].load_state_dict({name: torch.stack([state[name] for state in states]).mean(0) for name in states[0]})
    return networks[0]


def check(network: TrickNetwork, lessons: list[Lesson]) -> str:
    score, states = torch_scorer(network), {True: [], False: []}
    for lesson in lessons:
        listener = Listener(score)
        for line in lesson:
            listener.hear(line.template)
        states[is_scam(lesson)].append(listener.state)
    stopped, calm = states[True].count(HANG_UP), states[False].count(CALM)
    return f"{stopped} of {len(states[True])} new scams stopped, {calm} of {len(states[False])} new ordinary calls calm"


def learn_in_turns(
    phrases: list[Phrase], lessons: list[Lesson], heard: dict, chosen: argparse.Namespace, device: str
) -> list[TrickNetwork]:
    networks = []
    for run, left_out in enumerate(turns_of(lessons, chosen.runs)):
        learned = [lesson for place, lesson in enumerate(lessons) if place not in left_out]
        networks.append(learn(Mixer(phrases, 40 + run, heard, learned), chosen, device))
        found = check(networks[-1], [lessons[place] for place in left_out])
        print(f"run {run + 1} of {chosen.runs}: {found}", flush=True)
    return networks


def load_network() -> TrickNetwork:
    network = TrickNetwork(empty_encoder())
    network.load_state_dict(torch.load(NETWORK, map_location="cpu", weights_only=True))
    return network.eval()


def main() -> None:
    options = argparse.ArgumentParser()
    options.add_argument("--steps", type=int, default=400)
    options.add_argument("--runs", type=int, default=5)
    options.add_argument("--size", type=int, default=64)
    options.add_argument("--blank", type=float, default=0.15)
    options.add_argument("--rate", type=float, default=1.5e-4)
    options.add_argument("--head-rate", type=float, default=2e-3)
    chosen = options.parse_args()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    phrases, lessons, heard = load_phrases(), load_lessons(), load_heard()
    began = time.time()
    print(f"{len(phrases)} phrases and {len(lessons)} calls, learning on {device}", flush=True)
    network = average(learn_in_turns(phrases, lessons, heard, chosen, device))
    NETWORK.parent.mkdir(exist_ok=True)
    torch.save(network.state_dict(), NETWORK)
    print(f"done in {time.time() - began:.0f} s")


if __name__ == "__main__":
    main()
