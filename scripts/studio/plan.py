"""How a Studio render spends its time (render.py, story 10.15). The stills come first. The turn comes in the time that is
left: every fourth frame first, then the ones between them, so that whenever the time runs out there is a whole turn to send,
only with fewer frames. `make(i, seconds)` makes picture i in about `seconds`; `left()` says how many seconds are left."""
import time

SAVING = 10  # seconds kept for making the clip
LEAST = 3  # a frame made in less shows too much noise
AROUND = 1.5  # what a frame takes besides its own seconds: preparing it, removing its noise


def stills(count, total, left, make):
    """The stills: together less than half of the time, and at most 120 s for one."""
    for i in range(count):
        make(i, max(1, min(120, (left() - total * 0.55) / (count - i))))


def turn(frames, left, make, clock=time.monotonic):
    """The frames of the turn, as many as there is time for. Returns the step of the finest whole turn: 1 (every frame), 2, 4, or None."""
    order = [*range(0, frames, 4), *range(2, frames, 4), *range(1, frames, 2)]
    done, around = set(), AROUND
    for i, f in enumerate(order):
        if left() - SAVING < LEAST + around:
            break
        seconds, start = max(LEAST, (left() - SAVING) / (len(order) - i) - around), clock()
        make(f, seconds)
        around += 0.3 * (max(AROUND, clock() - start - seconds) - around)  # as this machine shows
        done.add(f)
    return next((s for s in (1, 2, 4) if done.issuperset(range(0, frames, s))), None)
