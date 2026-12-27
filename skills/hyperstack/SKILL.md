---
name: hyperstack
description: Picks, installs and uses the HyperStack Python packages - hypergraph (PyPI hypergraph-py, workflows of plain functions), hypster (configurations), superposition (PyPI superposition-py, imported as sp, records and approvals), hypernote (Jupyter notebooks from a CLI), hypercache (persistent caching), hyperlimit (adaptive concurrency) and hyperrules (rules as data). Use when installing or importing hypergraph, hypster, sp, hypernote, hypercache, hyperlimit or hyperrules, when choosing between them for a Python or AI workflow, or when fixing an error one of them raised.
---

# HyperStack

Seven Python packages by Gilad Rubin. Install only the ones the task needs; three have an install name or source you would not guess.

## Which package

| Need | Package | Install | Import | Start page |
| --- | --- | --- | --- | --- |
| Connect functions into a pipeline, agent loop or workflow that waits for a person | Hypergraph | `uv add "hypergraph-py>=0.2.0b1"` | `import hypergraph` | [Quick Start](https://hypergraph.giladrubin.com/introduction/quick-start.md) |
| Choose, nest, replay or optimize settings | Hypster | `uv add hypster` | `import hypster` | [Installation](https://hypster.giladrubin.com/getting-started/installation.md) |
| Record what ran, and hold an agent's change for approval | Superposition | `uv add "superposition-py[engine]>=0.1.0b2"` | `import sp` | [Overview](https://superposition.giladrubin.com/index.md) |
| Create, run and read Jupyter notebooks from a shell or script | Hypernote | `uv add "hypernote>=0.6.0" "jupyter-server-nbmodel==0.1.1a4" --dev` | `import hypernote` | [Getting started](https://hypernote.giladrubin.com/getting-started.md) |
| Keep the results of expensive calls | Hypercache | `pip install hypercache` | `import hypercache` | [Quickstart](https://hypercache.giladrubin.com/quickstart.md) |
| Find how many provider calls can run at once | Hyperlimit | `uv add git+https://github.com/gilad-rubin/hyperlimit.git` | `import hyperlimit` | [Overview](https://hyperlimit.giladrubin.com/index.md) |
| Match conditions stored as JSON or Markdown | Hyperrules | `uv add git+https://github.com/gilad-rubin/hyperrules.git` | `import hyperrules` | [Overview](https://hyperrules.giladrubin.com/index.md) |

- Hyperlimit and Hyperrules install from GitHub, not PyPI. The PyPI project named `sp` is unrelated to Superposition.
- Keep the `>=...b1` and `>=...b2` parts: they let the installer pick a beta of that one package.
- PyPI has Hypernote `0.6.0`. Its pages also describe changes made since then, so a detail there can be missing from the installed version.

## Core concepts

- **Hypergraph**: a node is a function with a named output, and an edge forms where an output name matches a parameter name. [Core concepts](https://hypergraph.giladrubin.com/core-concepts/getting-started.md)
- **Hypster**: a config is a function whose first argument is `hp: HP`; `values=` picks its parameters by name or dotted path. [Values & Overrides](https://hypster.giladrubin.com/in-depth/values-and-overrides.md)
- **Superposition**: the Gate checks authority and writes immutable records, while your own process runs the code. [Core concepts](https://superposition.giladrubin.com/core-concepts.md)
- **Hypernote**: Jupyter owns the `.ipynb` file; Hypernote owns the kernels, jobs and input around it. [Runtime model](https://hypernote.giladrubin.com/runtime-model.md)
- **Hypercache**: the key holds the method's inputs plus what `config=` returns. [Design decisions](https://hypercache.giladrubin.com/design.md)
- **Hyperlimit**: the limit rises after clean completions and halves on a throttle. [Overview](https://hyperlimit.giladrubin.com/index.md)
- **Hyperrules**: a rule is a dict with a `when` condition tree and a payload the engine never reads. [Overview](https://hyperrules.giladrubin.com/index.md)

## Common tasks

### Build a graph

```python
from hypergraph import Graph, SyncRunner, node

@node(output_name="doubled")
def double(x: int) -> int:
    return x * 2

@node(output_name="result")
def add_ten(doubled: int) -> int:
    return doubled + 10

graph = Graph([double, add_ten])
result = SyncRunner().run(graph, {"x": 5})
print(result["result"])   # 20
```

Branches and loops: [Routing](https://hypergraph.giladrubin.com/patterns/routing.md), [Agentic Loops](https://hypergraph.giladrubin.com/patterns/agentic-loops.md).

### Pause for a person

An `@interrupt` node returns the question; the answer arrives under `answer_name`. It needs `AsyncRunner`. Its return type must expose `answer_type`, as the small `Confirm` class on the page does.

```python
from hypergraph import AsyncRunner, Graph, interrupt, node

@interrupt(answer_name="decision")
def review(draft: str) -> Confirm:
    return Confirm(prompt="Publish this draft?", evidence=(draft,))

paused = await runner.run(graph, {"draft": draft})
completed = await runner.run(graph, {"draft": draft, paused.pause.response_key: True})
```

See [Human-in-the-Loop](https://hypergraph.giladrubin.com/patterns/human-in-the-loop.md). To keep a pause across a restart, see [Run Durable Work](https://hypergraph.giladrubin.com/how-to/run-durable-work.md).

### Configure and replay a run

```python
from hypster import HP, explore, instantiate, instantiate_with_params

def llm_config(hp: HP) -> dict:
    model_name = hp.select(["gpt-5.5", "gpt-5.5-mini"], name="model_name")
    temperature = hp.float(0.0, name="temperature", min=0.0, max=1.0)
    return {"model_name": model_name, "temperature": temperature}

explore(llm_config)
run = instantiate_with_params(llm_config, values={"model_name": "gpt-5.5-mini"})
replayed = instantiate(llm_config, values=run.params)
```

Save `run.params`, not the returned object. See [Create a Replayable Config](https://hypster.giladrubin.com/how-to/create-a-replayable-config.md).

### Cache a call

```python
from hypercache import CacheService, MemoryStore, cached

def _embedder_config(self) -> dict:
    return {"model": self.model}

class Embedder:
    cache: CacheService | None

    def __init__(self, model: str = "text-embedding-3-large"):
        self.cache = CacheService(MemoryStore())
        self.model = model

    @cached(config=_embedder_config)
    def embed(self, text: str) -> dict:
        return {"vector": [1, 2, 3], "text": text}
```

`@cached` works on instance methods only; use `cache.run(...)` for the rest. `CacheService.disk(path)` keeps entries across restarts. To cache a whole Hypergraph node, use Hypergraph's own [`cache=True`](https://hypergraph.giladrubin.com/patterns/caching.md) instead.

### Limit a provider

```python
import httpx
from hyperlimit import AdaptiveLimiter
from hyperlimit.httpx import LimitedTransport

limiter = AdaptiveLimiter(initial=3, floor=1, cap=12)
client = httpx.AsyncClient(transport=LimitedTransport(limiter=limiter))
```

`LimitedTransport` takes a permit for each HTTP attempt and reads 429s and `Retry-After` itself. It needs the extra: `uv add "hyperlimit[httpx] @ git+https://github.com/gilad-rubin/hyperlimit.git"`. See [HTTP admission](https://hyperlimit.giladrubin.com/index.md).

### Match a rule

```python
from hyperrules import RuleSet

when = {"field": "region", "operator": "in", "value": ["North", "South"]}
rules = RuleSet([{"when": when, "text": "Ship by truck."}])
print(rules.concat({"region": "North"}, key="text"))   # Ship by truck.
```

`first(context)` returns the first matching rule, or `None`. Group conditions with `{"combinator": "and", "conditions": [...]}`; `or` and `not` work the same way. Operators: `=`, `!=`, `in`, `not_in`, `is`, `>`, `<`, `contains`. See [Operators and missing values](https://hyperrules.giladrubin.com/index.md).

### Run a notebook

```bash
mkdir -p tmp
uv run hypernote setup serve --no-browser > tmp/hypernote-serve.log 2>&1 &
uv run hypernote setup doctor
uv run hypernote create tmp/demo.ipynb --empty --brief
uv run hypernote ix tmp/demo.ipynb -s 'value = 20 + 22; print(value)' --brief
```

Repeat `setup doctor` until it reports `"hypernote_api": "ok"` before you run `create`. See the [CLI reference](https://hypernote.giladrubin.com/cli.md).

### Approve an agent's change

```python
import sp

try:
    agent.instances.create(
        kind="product-variant", name="support-desk", using="support",
        values={"credit": 20}, scope=sp.ROOT, reason="raise the credit",
    )
except sp.ApprovalRequired as parked:
    maya.decide(parked.decision, option="create", reason="agreed")
```

`agent` and `maya` are sessions of an agent and a person. The [Overview](https://superposition.giladrubin.com/index.md) has the whole runnable script.

## Gotchas

- **Hypercache, shared entries**: without `config=`, two instances of a class share entries, so a second model can get the first one's answers.
- **Hypercache, disk limit**: a disk cache holds 1 GiB, then drops its oldest entries. Pass `max_size_bytes=` to change that, or `None` for no limit.
- **Hypercache, `TypeError` while the class is defined**: since `0.3.0`, `@cached` reads `self.cache`, and the class must declare `cache: CacheService | None`. For another name, declare it and pass `cache="_cache"`.
- **Hyperlimit, a limit that never moves**: outside `LimitedTransport`, the limiter adapts only when you call `record_success()` and `record_throttle()`.
- **Hyperrules, access rules**: a condition is false when its field is missing, so a `not` group around it turns true. Use `not_in` or `!=` instead.
- **Hypster, `NestedValueConflictError` "conflicts with hp.nest(values=...)"**: the parent config pinned that value. Remove the caller's value, or move the default into the child.
- **Hypster, `ValueError` "Unknown or unreachable parameters"**: the name is misspelled or belongs to a branch not selected. Run `explore(config, values=...)` to see the active branch.
- **Hypernote, `ix` returns `"status": "failed"` with no output**: `uv add hypernote` alone installs `0.5.0`, because `0.6.0` needs a pre-release of `jupyter-server-nbmodel` that uv skips unless you name it. Use the install command in the table.
- **Hypernote, nothing answers**: the CLI and the SDK need a running server; only `setup serve` starts one. Create `tmp` first, or the log redirect fails.
- **Hypernote, SDK `403`**: the CLI finds the server's token, the SDK does not. Set `HYPERNOTE_TOKEN` before `setup serve`, or pass `token=` to `hypernote.connect`.
- **Hypergraph, `IncompatibleRunnerError`**: a graph with an interrupt ran on `SyncRunner`. Use `AsyncRunner`.

## Where to look

Each package has its own site, `https://<package>.giladrubin.com`. Add `.md` to a page's URL to read it as Markdown; a site's first page is `/index.md`.

- [Hypergraph errors](https://hypergraph.giladrubin.com/api-reference/errors.md): what each error means and how to fix it.
- [Hypster public API](https://hypster.giladrubin.com/reference/api.md) and [error handling](https://hypster.giladrubin.com/reference/error-handling.md).
- [Hypster 0.9 to 0.10](https://hypster.giladrubin.com/migration/upgrade-0.9-to-0.10.md): after an upgrade starts raising.
- [Superposition API changes](https://superposition.giladrubin.com/decisions.md): a removed call and what to use instead.
- [Hypernote SDK](https://hypernote.giladrubin.com/sdk.md): notebooks from Python.
- [Hypercache API](https://hypercache.giladrubin.com/api.md): stores, policies and key rules.
- `https://<package>.giladrubin.com/llms.txt`: every page of that package with a one-line summary, such as [Hypergraph's](https://hypergraph.giladrubin.com/llms.txt). Read it when no link above fits.
