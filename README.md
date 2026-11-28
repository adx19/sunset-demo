# sunset-demo

The demo shop that [SunSet](https://github.com/adx19/sunset) cleans up: a small Vite + React store whose checkout
runs a Flagsmith A/B/n experiment. SunSet decides the winner, ships it in Flagsmith after a human types its name,
deletes the losing code with a codemod and opens the pull request here. 🎬 Demo video: https://youtu.be/j_DJq4f6U_k

**The experiment:** flag `checkout_button`, primary metric `purchase`, guardrail `refund_request`.

| Variant key | Button text | Code path |
|---|---|---|
| `control` | Checkout | `ClassicCheckout` |
| `Variant_1` (buy_now) | Buy now - free shipping | `BuyNowCheckout` |
| `Variant_2` (one_click) | 1-click buy | `OneClickCheckout` (and no shipping fee in `pricing.ts`) |

**Evidence:** cleanup PRs opened by SunSet and merged by a human: [#1](https://github.com/adx19/sunset-demo/pull/1),
[#2](https://github.com/adx19/sunset-demo/pull/2), [#3](https://github.com/adx19/sunset-demo/pull/3)
(each one ships `buy_now`, deletes the two losing variants, and keeps the analytics call). `main` is the shop after a
cleanup; the `baseline` tag is the shop with all three variants (`git reset --hard baseline`).

**Run it** (Flagsmith on `:8000`, see the SunSet README quickstart):

```sh
cp .env.example .env        # client-side key + server-side key from the Flagsmith UI
npm install
npm run dev                 # the shop on http://localhost:5173
npm run simulate            # SIMULATED TRAFFIC: 1500 identities into the experiment
npm test                    # vitest; also the gate SunSet runs before it opens a PR
```

`npm run demo:replay` is for the maintainer's recording setup: it restores a local Flagsmith dump
(`../flagsmith-infra/backups/pre-ship.dump`, not in this repo) and force-pushes `main` back to `baseline`, after
you type `replay`. The README is part of `baseline`, so it survives every replay.

MIT, see [LICENSE](LICENSE).
