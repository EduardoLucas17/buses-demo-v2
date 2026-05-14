# AI Kiosk Best Practices — Bus Ticket Sales

Research note for the kiosk AI flow (LangGraph-based). Focus: ASR errors, conversational flow recovery, and UX on large touchscreens in noisy public spaces.

---

## 1. ASR errors — what fails, what to do

Public transport stations are an adversarial environment for speech recognition: ambient noise can drop ASR accuracy by ~30% and silently strip information ("December 15th" → "December") with no signal in the transcript that data is missing.

### Failure modes to design for (Hamming AI production data)

| Failure mode | Practical mitigation |
| --- | --- |
| **Noise-driven omissions** — entities silently dropped | Entity-presence guard before advancing the flow; never accept a slot as filled unless the slot value passed validation. Inject background noise into pre-deploy synthetic tests. |
| **Substituted intents** — plausible-but-wrong substitutions ("buy" ↔ "cancel") | Hard confirmation step before any irreversible action (payment, cancellation). Maintain a pinned regression set with adversarial near-homophones. |
| **Formatting drift** — "120" → "one two zero" | Normalize outputs *and* assert on shape downstream; parse failures should be a tracked metric, not silent. |
| **Truncation / endpointing** — agent cuts the user off mid-utterance | Tune endpointing / VAD silence thresholds; if clarification-request rate rises, treat as a signal to relax endpointing rather than to patch app logic. |
| **Hallucinated transcripts during silence** | Never let a fresh hallucinated transcript trigger a side-effect (slot mutation, payment). Require explicit confirmation. |
| **Accent / dialect variance** | For Peru: train/eval with regional Spanish (Andean, Amazonian, Costa). Test with synthetic diverse voices. Plan a recovery dialogue rather than chasing 100% recognition. |
| **Silent regressions on vendor / model updates** | Pin a regression baseline and replay it on every ASR provider update. Don't trust "minor version" changes. |

### Engineering defaults

- **Treat noise-robust end-to-end ASR as the default.** Multi-condition training (audio that already contains traffic hum, HVAC, overlapping voices) cuts WER by up to 7.5% vs clean-trained models.
- **Avoid aggressive front-end denoising.** Spectral subtraction has been shown to increase WER ~15% by stripping speech harmonics. Counter-intuitive but consistent finding.
- **Latency budget ≈ 300 ms** for the streaming path if you want the bot to feel responsive.
- **Train on real captured audio**, not studio recordings. Pipe anonymized failed-turn audio back into the training set.
- **Hardware-side mitigations:** directional / beam-forming mic, push-to-talk or wake button (eliminates large noise classes entirely on a stationary kiosk).

---

## 2. Conversational flow recovery

The single most-cited rule: **repair must succeed within ~6 turns** or the user abandons (frontiersin / Mensch und Computer 2024 studies).

### Repair strategies — ranked by user acceptability

**Effective** (use these):

1. **Clarification request** — ask for the specific missing slot. *Strongest predictor of positive user acceptance across the literature.*
2. **Expose the system's understanding** — "I heard *Trujillo at 3pm tomorrow*. Is that right?" Surfaces the model so the user knows *which* word to correct.
3. **Offer choices / disambiguation** — "Did you mean *Lima → Trujillo* or *Lima → Tarapoto*?" Especially valuable when ASR confidence is borderline.
4. **Acknowledge the misunderstanding** before re-asking — "Sorry, I didn't catch that — which destination?"
5. **Summarize-back at decision points** — recap the slots filled so far before payment.

**Avoid:**

- **Generic "I didn't understand, try again"** — provides no actionable resource to the user.
- **Hard cancel / restart the whole flow** — Google Assistant did this in 90% of failure cases and was rated low. Always preserve already-filled slots on repair.
- **Dumping help / instructions** — users dislike being told how to talk to the machine.
- **"Let me search the web"** — consistently the lowest-rated strategy. Don't punt.

### Concrete flow patterns

- **Slot-level confidence routing.** If ASR confidence on a slot is below threshold → explicit confirmation. Above threshold → implicit confirmation (echo it back in the next sentence).
- **Progressive specificity.** First fallback = re-ask the same question. Second fallback = offer 2–3 options as touch buttons. Third fallback = handoff (human / staff badge).
- **Never advance with missing entities.** Implement an `entity_presence_check` node in LangGraph before any state transition that would trigger payment.
- **Confirm-before-commit on irreversible actions.** Final summary screen with read-back ("Lima → Trujillo, tomorrow 14:00, S/45, seat 12. Confirm payment?") — must require an explicit affirmative.
- **Always offer a touch escape hatch.** Voice-only paths are a trap in noisy stations.

---

## 3. UX on large touchscreens (kiosk-specific)

### Layout & accessibility

- **Touch targets ≥ 44×44 px (~20 mm)** with ≥ 5 mm padding between elements. Public-context users wear gloves, push with knuckles, have wet hands — be generous.
- **ADA reach band**: interactive elements between 15" and 48" from the floor; main content centered near ~48" with a slight forward tilt (cuts glare, helps wheelchair users).
- **30" × 48" unobstructed approach space** in front of the kiosk.
- **High contrast + large fonts** as defaults, not as an "accessibility mode."
- **Multiple input modes available simultaneously**: touch, voice, and physical buttons (or large hit zones acting as buttons). Never force a single modality.

### Information architecture

- **Destination-first, not ticket-type-first.** RATP / MTA user-research finding: users know *where they're going*, not which fare class applies. Ask the destination, then the kiosk recommends the ticket. This is the single most-cited UX lesson from transit ticketing studies.
- **Reduce choice overload.** Don't paginate every possible route — surface top destinations, recent destinations, and a free-text/voice/map fallback.
- **One decision per screen** for novice users; combine screens only after observing veterans.
- **Errors shown at the point of error**, not on submit. "That seat is taken, pick another" appears next to the seat map.
- **Consistent persistent affordances** — Back, Help, Restart, Switch-to-staff. Same place every screen.

### Multimodal confirmation pattern

The KLM Schiphol prototype (Curamando + Q42) and current kiosk-industry consensus converge on the same pattern:

> **Voice for input, touchscreen for confirmation.**

Users say what they want ("two tickets to Trujillo tomorrow afternoon"); the screen shows what the system understood as touchable cards; the user **taps to confirm** before payment. This:

- Sidesteps ASR confirmation ambiguity (no "did you say yes?" failure loops).
- Gives a visual audit trail of the transaction.
- Inclusive for hard-of-hearing users and for users who suddenly can't or won't talk.
- Speaks-the-language-of-the-station: even in chaos, a tap is unambiguous.

### Tone

- **Humanized but bounded.** A friendly assistant persona reduces friction (especially for illiterate or first-time users) but the bot should never apologize so verbosely that it slows the flow.
- **No "huh?"-style natural fillers** — they read as broken, not natural.
- **Localize register** — for Peruvian Spanish, calibrate formality (tú vs usted) to the brand. Pick once and be consistent.

---

## 4. Concrete recommendations for the bus kiosk

Drawing the threads together, the highest-leverage choices for this product:

1. **Multimodal by default.** Voice as a fast-path; the touchscreen is the source of truth. The user confirms on screen, always.
2. **Slot-based LangGraph state with explicit confirmation gates.** Map the flow as: origin → destination → date → time → seats → passenger info → confirmation → payment. Each transition gated on entity-presence + (for low-confidence ASR) explicit confirm.
3. **Three-tier fallback ladder.** Re-ask → offer touch choices → human handoff. Never reset the whole flow on a single failure; preserve filled slots.
4. **Destination-first conversational opener.** "¿A dónde viajás?" — not "¿Qué tipo de pasaje querés?". The bot maps destination → fares, not the user.
5. **Adversarial test set before launch.** Noise-injected synthetic dialogs covering: terminal PA announcements, multiple speakers, regional accents, near-homophone destinations, partial utterances, silence-triggered hallucinations.
6. **Production observability for ASR.** Track per-slot confidence, clarification-request rate, abandonment turn, parse-failure rate. These are your canaries.
7. **Hard guardrails on payment.** No payment trigger without a clean, explicitly-confirmed summary screen. Hallucinations and substituted intents are the failure modes that matter most here.
8. **Hardware considerations** worth requesting from devops/hardware: directional microphone, optional push-to-talk button, screen at ADA height with slight tilt, glove-friendly capacitive layer.

---

## 5. UX kiosk — extras (QR, timeouts, privacy)

### QR code handoff: kiosk → mobile

Two patterns exist (per EMVCo / World Bank fast payments guide):

- **Merchant-presented (kiosk → user phone, recommended for buses):** kiosk generates a dynamic QR encoding amount + transaction ID; user scans with their wallet app; transaction flows back to POS. Eliminates manual amount entry errors, supports tokenized payment, and is PCI-compliant by construction since card data never enters the kiosk.
- **Customer-presented (user phone → kiosk):** less relevant here — would require a kiosk-mounted scanner and is more common in vendor-side POS.

Practical patterns for the bus kiosk:

- **Dynamic, single-use QR** scoped to one transaction with a short TTL (e.g. 5–10 min) — never static codes for payment.
- **QR for *post-purchase handoff* of the ticket itself** is the bigger UX win: print a paper ticket *and* let the user scan a QR to receive the boarding pass on their phone, get directions, or recover the ticket if paper is lost. KLM and most airlines do exactly this.
- **QR as escape hatch from a broken voice flow:** if the AI gets stuck, the screen can offer "escaneá este QR para terminar la compra en tu celu" — moves the transaction to a familiar mobile interface. This is a high-value graceful-degradation path.
- **Mercado Pago integration:** since the project already has `rapitech_mercado_pago_buses`, leverage its native QR/Pago Link flow rather than reinventing.

### Timeouts and inactivity

Different timeout windows for different states (per kiosk industry consensus):

| State | Recommended window | Action |
| --- | --- | --- |
| Idle (attract loop) | n/a | Display attract content, no session yet. |
| Mid-conversation, no input | **20–30 s** prompt: "¿Seguís ahí?" | Soft re-engagement. |
| Mid-conversation, no input after prompt | **+10–15 s** | Reset session, return to attract loop. |
| Payment screen | **60–120 s** | Users need time to find wallet/cash; longer window is appropriate. |
| Post-payment receipt | **30 s** | Auto-print + reset. |

**Critical:** session reset must **wipe all PII from memory and DOM** — name, phone, email, document number, partial payment data. Microsoft Edge kiosk mode uses InPrivate sessions for exactly this reason; the bot's state should be hard-reset (not just navigated away from) and the LLM context buffer flushed.

### Privacy in a public space

A bus terminal screen is shoulder-surfed by definition. Mitigations:

- **Never display full document numbers, phone numbers, or full names** on screen mid-flow. Mask: "***45678", "+51 *** *** 234". Show fully only on final confirmation, briefly, with a "next person waiting?" copy that nudges users not to linger.
- **Print, don't display, sensitive output** when there's a choice (the printed ticket is in the user's pocket; the screen is public).
- **Voice in public is a privacy attack surface.** Users say their full name and document number aloud to the kiosk. Offer a *touch-only* path for sensitive fields (passenger document, contact details) even when the rest of the flow is voice-driven. The KLM prototype made this explicit: voice for "what do you want", touch for "who you are".
- **No screenshots / no opportunistic photos.** GDPR/CCPA/ley peruana de protección de datos all imply: log only what's needed, never persist raw audio without consent, and auto-delete transaction logs after a defined window (typical: 90 days for transactional, longer only with legal basis).
- **Camera-based features** (if used for accessibility, biometrics, or shoulder-surfer detection): explicit consent screen + clear indicator LED when the camera is recording. Compliance with local biometric data laws is non-negotiable.

---

## 6. LLM / agent architecture for sales kiosks

### State machine vs open dialogue — the spectrum, not a binary

The two extremes:

- **Pure state machine:** rigid menu tree, every transition pre-coded. *High reliability, low UX flexibility.* Old TVMs.
- **Pure open dialogue:** free-form LLM with tools, no enforced structure. *High flexibility, low reliability for transactions.* What McDonald's tried.

The production consensus (OpenAI's "Practical guide to building agents", LangChain guardrails docs, NeMo Guardrails) is a **hybrid**: a deterministic skeleton with LLM-powered slots.

**Recommended architecture for the bus kiosk:**

- **Top-level: explicit state machine in LangGraph.** Nodes for: greet → collect_destination → collect_date → collect_passengers → select_seat → collect_passenger_data → confirm → payment → receipt. Edges are explicit, not LLM-decided.
- **Inside each node: LLM-driven slot extraction + small-talk handling.** The LLM understands the user's utterance ("quiero ir mañana a Trujillo con mi señora") and fills slots, but cannot decide to *skip* a node, *invent* a node, or *jump* directly to payment.
- **Tools, not free-form responses, for system actions.** Searching schedules, holding a seat, creating a booking, calling Mercado Pago — all are tool calls with typed inputs/outputs. The LLM proposes; the orchestrator executes.
- **No tool can be called on a *raw* ASR turn.** Side-effect tools require either (a) high ASR confidence + a confirmation slot already validated, or (b) explicit user "yes/confirmar" after a read-back summary.

### Guardrails — what the AI is allowed to say or promise

These map directly to NVIDIA NeMo Guardrails / Guardrails AI / LangChain guardrails patterns:

- **Topical guardrail:** the bot only talks about bus travel. "What's the weather in Lima?" → polite redirect.
- **Factual guardrail:** prices, schedules, routes, seat availability come *only* from tool calls, never from the LLM's parametric knowledge. Reject any model-generated price string that didn't come from the schedule API.
- **Promise guardrail:** the bot cannot promise refunds, discounts, seat changes, or anything else outside the documented sales flow. Explicit deny-list of phrases ("te devolvemos", "te regalamos", "puedo cambiarte gratis", etc.) plus an LLM-judge check on responses.
- **Output guardrail:** validate every LLM response against a JSON schema before rendering. If the response should fill 3 slots and only 2 are present, that's an error condition — re-ask, don't render half-broken UI.
- **PII guardrail:** detect document numbers / card numbers in the user's *spoken* input and redact them in logs (don't pipe full PAN to LangSmith).

### Payment idempotency

Stripe's canonical pattern, applicable to Mercado Pago and any payment processor:

- **Generate a UUIDv4 idempotency key client-side** (kiosk-side) the moment the user confirms the cart. *Not* server-side — server-generated keys defeat the purpose of retry safety.
- **Reuse the same key for every retry** of the same logical transaction. The server caches the first response (success *or* failure) for the key and replays it on subsequent attempts.
- **The key's lifecycle is the cart's lifecycle.** A new cart = new key. Resetting the kiosk session = new key.
- **Connection errors → retry with same key.** API errors (4xx) → new key. Stripe's rule and it's the right rule.
- **Exponential backoff + jitter** on retries (start 250 ms, cap 5 s, full jitter).
- **Critical for kiosks:** the kiosk may *believe* the payment failed (network drops at the wrong moment) when the processor actually charged the user. Without idempotency, the user gets double-charged. With idempotency + a "check transaction status by key" endpoint, the kiosk can recover gracefully.
- **Store the idempotency key + payment status in the Odoo `sale.order` record**, not just in transient kiosk memory. If the kiosk crashes mid-payment, an operator can look up the order by key and resolve it.

### Agent observability

A kiosk fleet without observability is invisible — you'll learn about bugs from angry customers, not metrics.

- **Tracing per turn:** LangSmith (or Langfuse / LangWatch as alternatives) traces every node entry/exit, every tool call, every LLM input/output. Free / OSS option: Langfuse self-hosted.
- **Per-trace metadata to attach:** kiosk_id, terminal_id, session_id, route, ASR confidence per turn, total turns, time-to-first-token, time-to-confirm, abandonment turn (if any), final outcome (sold / abandoned / handoff).
- **Sampling:** trace 100% in early production, downsample to ~10–20% once volume grows but always trace 100% of failures and abandoned sessions.
- **PII handling in traces:** redact before sending. LangSmith supports request-side scrubbing; don't rely only on it.
- **Per-kiosk dashboards:** abandonment rate, ASR-triggered handoff rate, payment success rate, avg time to ticket. Compare kiosks against each other — a single kiosk with 3x the abandonment is usually a hardware/location problem, not a software one.

---

## 7. Real-world case studies

### McDonald's × IBM drive-thru — what to avoid

**Timeline:** partnership announced 2021 ("Automated Order Taker"), expanded to ~100 US drive-thrus, killed July 31, 2024 after viral failure videos.

**What went wrong (per Restaurant Dive, AI Incident Database #475, multiple analyses):**

- **Open-dialogue NLU couldn't handle real-world inputs:** background traffic, passenger conversations, food-truck-style colloquialisms, dozens of accents. The system confidently added wrong items rather than asking for confirmation.
- **No graceful escape:** when confused, the system kept transacting instead of bailing out to a human. Customers got bacon-topped ice cream and $200 of McNuggets.
- **No customer-side correction loop:** the in-car screen showed the order, but errors had to be corrected verbally — and the same broken ASR ran the correction.
- **No incrementalism:** rolled out to 100 stores at once. When it failed, it failed in public, on TikTok.

**Lessons for the bus kiosk:**

- Open dialogue without a deterministic skeleton **does not work for paid transactions**.
- Always provide a touch-confirmable mirror of what the AI thinks it heard.
- Pilot in 1–3 terminals before fleet rollout. Define explicit kill-switch criteria (e.g. >25% abandonment, >5% wrong-route bookings).
- "Better wrong-but-fast" is a worse failure mode than "slow-but-asks-for-confirmation". The kiosk should err on the side of confirmation, *especially* early.

### Self-checkout retail with voice & AI (Walmart, Costco, Target, Amazon)

**State of play 2024–2025:**

- 86% consumer usage but theft rates 65% higher than staffed lanes; Walmart estimates $3B annual loss.
- Walmart's response: AI-vision missed-scan detection + "Associate is on the way" prompts, plus exit receipt scanning. Voice activation added in some stores primarily for accessibility, not as the main modality.
- Amazon "Just Walk Out" is the opposite bet — *no* checkout at all, computer vision + sensor fusion. Has reliability issues of its own (false positives on items, backend human review of "AI" decisions).
- Costco/Target have scaled *back* self-checkout in some stores; the industry consensus is that self-checkout is too valuable to drop but requires AI assistance to remain viable.

**Lessons for the bus kiosk:**

- **Add a vision-based sanity check where it's cheap.** If the kiosk has a forward camera, basic occupancy detection ("nobody in front") is useful to trigger session reset.
- **Voice is most valuable as an accessibility / inclusion feature, not as the primary UX.** Same conclusion that retail is converging on.
- **Loss prevention parallel:** in retail it's theft; in bus ticketing it's mis-issuance (wrong route, wrong date, wrong passenger). Both deserve a "second pair of eyes" — for ticketing, that's the explicit screen confirmation pre-payment.

### Airport kiosks — biometric & multimodal precedent

SITA / Thales / Amadeus deployments (Smart Path, Fly to Gate):

- Sub-3-second facial match at ≥99% accuracy; passenger throughput up 30%.
- 75% of airports and 85% of airlines plan biometric ID processing by 2027 (SITA 2025 report).
- "Free Flow" — passenger walks through a corridor, vision tracks them, no kiosk interaction at all where regulation permits.
- Accessibility is a hard requirement at every checkpoint: voice, screen reader, alternative input. Airports lead here because they must by regulation.

**Lessons for the bus kiosk:**

- Biometric ID is **not** appropriate here (regulatory burden, consent, public-space privacy concerns) but the **multimodal pattern is the right reference**: passport scan + face match + screen confirm = analogue to barcode boarding pass + face/seat confirm + screen confirm.
- Throughput numbers: airports achieved 30% speedup *not* by adding AI, but by removing unnecessary steps and parallelizing. Same opportunity exists in bus ticketing (e.g. let the user pre-fill on mobile, scan a QR at the kiosk).

---

## 8. Trends 2025–2026

### Multimodal LLMs (vision + voice realtime)

- **GPT-4o Realtime API + Vision** is the current reference for speech-to-speech with image input. Real-world latency in the 0.4–0.8 s range, far below the previous ASR→LLM→TTS pipeline (often 2–4 s).
- **Open-source: VITA-1.5** is the leading open multimodal speech+vision model; bridges the gap toward GPT-4o-class capabilities without a vendor lock-in. Llava family for vision-language.
- **Implication for the bus kiosk:** a single multimodal model can replace ASR + NLU + TTS as separate pipelines, simplifying the stack and cutting end-to-end latency. *But* the architectural recommendation (state machine + tool calls + guardrails) remains the same — multimodal just changes the model boundary, not the orchestration.
- **Caveat:** GPT-4o Realtime is cloud-only and adds payment-data risk if not carefully scoped. Hash / redact before the audio hits the API.

### Edge / on-device ASR (Whisper)

- **WhisperKit on-device:** 0.46 s median latency, 2.2% WER — matches or beats cloud ASR. (On Apple Silicon / Ryzen AI NPU class hardware.)
- **Distil-Whisper:** 6x faster than Whisper-large, 49% smaller, within 1% WER. Sweet spot for kiosk hardware.
- **Edge-vs-cloud tradeoff:**

| Factor | Cloud ASR (Deepgram / OpenAI) | Edge ASR (Whisper local) |
| --- | --- | --- |
| Latency | 80–200 ms streaming | 30–100 ms (on capable hardware) |
| Cost | Per-minute API | Hardware once + electricity |
| Internet dependency | Yes — kiosk dies without it | None — survives outages |
| Privacy | Audio leaves the kiosk | Stays local |
| Accuracy | Best in class, especially on accented Spanish | Very close, gap shrinking |
| Maintenance | Vendor updates can regress (silent) | You control updates |

- **Recommendation for bus terminal context:** strongly prefer **edge ASR**. Terminal Wi-Fi/4G is often poor, the kiosk must keep working during outages, and privacy/cost favor local. Edge ASR + cloud LLM (for the dialog logic) is the realistic 2026 stack.
- **Edge LLMs** (Llama 3 / Qwen 2.5 / Phi-3 on local hardware) are still meaningfully worse than GPT-4o-class for complex dialogue management. Realistic split: edge for ASR + simple slot extraction, cloud for high-stakes reasoning.

---

## 9. Top 10 prioritized improvements (matrix)

Priority ranking based on **impact / effort / risk** for the buses-backend kiosk. Impact = how much this reduces the "no entiende el flujo" complaint. Effort = engineering days. Risk = probability of breaking something in production.

| # | Improvement | Description | Impact | Effort | Risk | Notes |
|---|---|---|---|---|---|---|
| 1 | **Multimodal confirmation pattern** | User speaks; screen shows interpreted slots as tappable cards; tap to confirm before any side-effect | 🔴 High | 🟡 Medium (UI + state) | 🟢 Low | Single biggest win. Direct fix for "comete errores al escuchar". Validated by KLM. |
| 2 | **Payment idempotency keys** | UUIDv4 per cart, sent with every Mercado Pago call; cached server-side; safe-retry on connection errors | 🔴 High | 🟢 Low–Medium | 🟢 Low | Prevents double-charges, which are the worst customer-trust failure mode. Industry-standard (Stripe). |
| 3 | **Explicit state machine in LangGraph + slot-level confirmation gates** | Hybrid architecture: deterministic top-level flow, LLM only fills slots | 🔴 High | 🟡 Medium | 🟡 Medium | Probably partially done already — odoo-dev's audit will tell. Removes most "no entiende el flujo" cases. |
| 4 | **Three-tier fallback ladder (re-ask → touch options → handoff)** | Never reset the whole flow; preserve filled slots on every failure | 🔴 High | 🟢 Low | 🟢 Low | Cheap, high-impact. Maps directly to the most-preferred repair strategies in literature. |
| 5 | **Edge ASR (Distil-Whisper or WhisperKit-class) with noise-robust training** | Replace cloud ASR with on-device; multi-condition training with terminal noise; tuned to peruvian Spanish | 🔴 High | 🔴 High (hardware + ML eval) | 🟡 Medium | Best long-term answer but takes time. Pilot on 1 kiosk. |
| 6 | **Per-session privacy & timeout hardening** | InPrivate-style state reset, PII masking on screen, idle prompts, hard wipe on timeout | 🟡 Medium | 🟢 Low | 🟢 Low | Compliance + trust. Easy to do correctly upfront, painful to retrofit. |
| 7 | **Production observability (LangSmith / Langfuse)** | Per-turn tracing, per-kiosk dashboards, alerting on abandonment / parse-fail / payment-fail rates | 🟡 Medium | 🟢 Low–Medium | 🟢 Low | Prerequisite for everything else. You can't improve what you can't see. |
| 8 | **Adversarial test set & noise-injected eval** | Pre-deploy synthetic dialogs: terminal noise, regional accents, near-homophone destinations, hallucination triggers | 🟡 Medium | 🟡 Medium | 🟢 Low | Doesn't improve runtime but catches regressions cheaply. Pairs with #7. |
| 9 | **LLM guardrails (topical, factual, promise, output, PII)** | Reject off-topic, model-hallucinated prices/promises, schema-invalid outputs | 🟡 Medium | 🟡 Medium | 🟡 Medium | Critical to avoid a McDonald's-style PR disaster. Start with output-schema validation as the highest-leverage subset. |
| 10 | **QR handoff escape hatch + post-purchase ticket QR** | QR option from any stuck flow → finish on mobile; QR on the printed ticket for mobile recovery | 🟡 Medium | 🟢 Low (leverages existing Mercado Pago) | 🟢 Low | Graceful degradation. The single best fix when the AI fails irrecoverably. |

**Suggested rollout order:** 1 + 2 + 4 + 6 + 7 + 10 (the "low-risk wins" cluster) → 3 + 8 + 9 (architectural / quality cluster) → 5 (heavy ML work) as a separate track.

---

## 10. Metrics to instrument

The KPI set the bus kiosk should track from day one. All should be per-kiosk and per-route, segmentable by time of day (rush hour vs off-peak vs night).

### Funnel & outcome metrics

| Metric | What it measures | How to compute | Healthy range |
|---|---|---|---|
| **Session completion rate** | % of sessions that end in a ticket sold | sessions_with_ticket / total_sessions | >70% for assisted-AI, >85% mature |
| **Abandonment-by-step rate** | Where users drop out | abandoned_at_step / sessions_reaching_step | <5% per step except payment |
| **Time-to-ticket (p50, p95)** | Speed from greet → ticket printed | timestamp diff | p50 <90 s, p95 <240 s |
| **First-attempt success rate** | % of sessions completed without any repair turn | sessions_zero_repair / total_sessions | >50% |
| **Human handoff rate** | % escalated to staff (where applicable) | handoffs / total_sessions | <10% (lower means AI is doing its job) |

### ASR / NLU quality metrics

| Metric | What it measures | How |
|---|---|---|
| **Per-slot ASR confidence (avg, p10)** | Recognition quality by field | aggregate from ASR provider per slot |
| **Clarification request rate** | % of turns that triggered a re-ask | repair_turns / total_turns |
| **Parse failure rate** | LLM output that didn't validate against schema | schema_failures / total_llm_outputs |
| **Entity completeness rate** | % of slots filled without manual touch correction | voice_filled / total_slot_fills |
| **Turn count to completion (p50, p95)** | How chatty the flow is | turns per completed session |

### Payment & reliability metrics

| Metric | What it measures | How |
|---|---|---|
| **Payment success rate** | Net of retries | succeeded_payments / attempted_payments |
| **Payment retry rate** | Idempotent retries triggered | retry_attempts / payment_attempts |
| **Double-charge incidents** | Should be zero. Alert immediately on non-zero. | server-side cross-check on idempotency keys |
| **Kiosk uptime** | Hardware/software availability | health-check failures per day |
| **Network-loss session survival** | Sessions completed during a network blip | sessions_during_outage_completed / sessions_during_outage |

### LLM / cost metrics

| Metric | What it measures | How |
|---|---|---|
| **Tokens per session** | Cost signal + verbosity signal | sum of input+output tokens per LangSmith trace |
| **Tool-call success rate** | % of tool calls that returned without error | LangSmith trace aggregation |
| **Guardrail-triggered rate** | How often the bot got blocked from doing something it shouldn't | per-guardrail counter |
| **LLM time-to-first-token (p50)** | UX-perceived latency | LangSmith trace |

### How to instrument

- **LangSmith** or **Langfuse** for trace-level data (every turn, every tool call, every LLM call) — emits 95% of the above with minimal code changes.
- **Prometheus + Grafana** for per-kiosk operational dashboards (uptime, error rates, payment metrics).
- **Sentry** (or equivalent) for crash / unhandled-exception reporting.
- **Critical alarms (PagerDuty / Slack):** payment failure rate >5%, any double-charge, kiosk down >5 min during operating hours, abandonment rate >2x baseline on any kiosk.

---

## 11. Anti-patterns to avoid

Explicit list of "don't do this". Each is sourced from the literature / case studies above.

1. **Pure open-dialogue LLM driving a transaction** — McDonald's-IBM mode. The LLM cannot be the sole authority on what just happened.
2. **Resetting the whole flow on any error** — wipes filled slots, frustrates users. Google Assistant did this 90% of the time and was rated lowest.
3. **Generic "no te entendí, repetí"** — provides no actionable resource. Always reflect *what* was misunderstood.
4. **Voice-only confirmation of high-stakes actions** — "did you say yes?" loops are an ASR-failure death spiral. Always require touch confirmation for payment.
5. **Aggressive front-end denoising before ASR** — spectral subtraction can *increase* WER by ~15%. Use noise-robust trained models instead.
6. **Trusting LLM-generated prices, schedules, or seat availability** — these must come from tool calls. Always.
7. **Storing PII in raw LLM context without redaction** — leaks into LangSmith traces, model fine-tunes, vendor logs.
8. **Server-generated idempotency keys** — defeats the whole point. Client-generated, persisted by the kiosk, reused across retries.
9. **Hardcoded English-style endpointing for Spanish users** — Spanish utterances tend to be longer; aggressive VAD cuts them off mid-sentence. Truncation = "no entiende el flujo".
10. **Big-bang rollout** — McDonald's did 100 stores. Pilot in 1–3 terminals, define kill-switch criteria upfront.
11. **Synchronous payment in the conversational thread** — payment confirmation should be a separate, idempotent, retry-safe operation, not "wait for the LLM to finish its sentence".
12. **Static QR codes for payment** — replay-attack vector. Always dynamic, scoped to one transaction with short TTL.
13. **No timeout on idle sessions** — leaves PII on screen for the next user. Worst-case privacy failure mode.
14. **Treating accessibility as an afterthought** — kiosks in transit hubs serve people with low literacy, motor impairments, sensory impairments. Voice is *one* alternative input; touch with very large targets + screen reader output is non-negotiable.
15. **Logging full audio without consent** — local biometric / privacy law violation. If you must log audio for QA, anonymous, sampled, opt-in, short retention.

---

## Sources

- [7 Voice Agent ASR Failure Modes in Production — Hamming AI](https://hamming.ai/blog/7-voice-agent-asr-failure-modes-in-production)
- [Noise-Robust Speech Recognition: 2025 Methods & Best Practices — Deepgram](https://deepgram.com/learn/noise-robust-speech-recognition-methods-best-practices)
- [Contextual ASR Error Handling with LLMs Augmentation — COLING 2025](https://aclanthology.org/2025.coling-industry.32.pdf)
- [Common Voice AI Agent Challenges and How to Fix Them — Beconversive](https://www.beconversive.com/blog/voice-ai-challenges)
- [An analysis of dialogue repair in virtual assistants — Frontiers in Robotics and AI](https://www.frontiersin.org/journals/robotics-and-ai/articles/10.3389/frobt.2024.1356847/full)
- [Resilient Chatbots: Repair Strategy Preferences for Conversational Breakdowns — CHI 2019](http://qveraliao.com/chi19-1.pdf)
- [Troubleshooting Conversations: Exploring Chatbot Repair Strategies — Mensch und Computer 2024](https://dl.acm.org/doi/fullHtml/10.1145/3670653.3677496)
- [Mastering Conversation Repair — Sparkco](https://sparkco.ai/blog/mastering-conversation-repair-techniques-and-best-practices)
- [Kiosk UI Design: 6 Tips for a More Intuitive Experience — KIOSK](https://kiosk.com/kiosk-ui/)
- [Digital kiosks: Key Insights on accessible & inclusive UX — UserWay](https://userway.org/blog/kiosk-accessibility/)
- [ADA Compliant Kiosk Guide 2025 — Shimeta](https://shimetadevice.com/ada-compliant-kiosk-accessibility-guide/)
- [How we built a new prototype of RATP's ticket vending machine — Caroline Graver (Medium)](https://medium.com/design-bootcamp/how-we-built-a-new-prototype-of-ratps-ticket-vending-machines-thanks-to-direct-observation-of-the-67834ef03b81)
- [AI-powered kiosk interface: KLM case study — Curamando](https://curamando.com/blog/conversational-ai-kiosks-to-streamline-transfers-for-klm-passengers)
- [The New Modality Stack: How Interactive Systems Are Moving Beyond the Touchscreen — Kiosk Industry](https://kioskindustry.org/the-new-modality-stack-how-interactive-systems-are-moving-beyond-the-touchscreen/)
- [User Interface Design for Public Kiosks: Taiwan HSR TVM Evaluation — ResearchGate](https://www.researchgate.net/publication/220587882_User_Interface_Design_for_Public_Kiosks_An_Evaluation_of_the_Taiwan_High_Speed_Rail_Ticket_Vending_Machine)

### Case studies & real-world deployments

- [McDonald's ends IBM drive-thru voice order test — Restaurant Dive](https://www.restaurantdive.com/news/mcdonalds-ibm-drive-thru-automation-voice-ordering-ai/719085/)
- [Incident 475: McDonald's / IBM AI Drive-Thru — AI Incident Database](https://incidentdatabase.ai/cite/475)
- [The Rise and Fall of AI at the McDonald's Drive-Thru — AI News](https://www.artificialintelligence-news.com/news/the-rise-and-fall-of-ai-at-mcdonalds-drive-thru/)
- [3 lessons from the failed McDonald's AI drive-through experiment — Ten Past Tomorrow](https://www.tenpasttomorrow.com/blog/the-failed-mcdonalds-ai-drive-through-experiment)
- [Walmart Self-Checkout with AI & RFID Security Updates — Kiosk Industry](https://kioskindustry.org/walmart-self-checkout-ai-rfid/)
- [AIOps for Customer Experience: Amazon Just Walk Out Lessons — CMSWire](https://www.cmswire.com/customer-experience/aiops-for-customer-experience-amazon-just-walk-out-lessons/)
- [SITA Smart Path: biometrics at airport kiosks](https://www.sita.aero/solutions/sita-at-airports/sita-passenger-processing/sita-smart-path/)
- [Thales — Fly to Gate: touchless biometric journey](https://www.thalesgroup.com/en/markets/digital-identity-and-security/government/eborder/airport-self-service-solutions)
- [How next-generation kiosks are transforming the airport experience — Kiosk Marketplace](https://www.kioskmarketplace.com/articles/how-next-generation-kiosks-are-transforming-the-airport-experience/)

### LLM / agent architecture

- [A practical guide to building agents — OpenAI](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/)
- [Guardrails — LangChain docs](https://docs.langchain.com/oss/python/langchain/guardrails)
- [NeMo Guardrails — NVIDIA (GitHub)](https://github.com/NVIDIA-NeMo/Guardrails)
- [Guardrails AI (open source library)](https://github.com/guardrails-ai/guardrails)
- [LLM guardrails: Best practices for deploying LLM apps securely — Datadog](https://www.datadoghq.com/blog/llm-guardrails-best-practices/)
- [LangSmith Observability — LangChain](https://docs.langchain.com/langsmith/observability)
- [LangSmith for Agent Observability: Tracing LangGraph + Tool-Calling End-to-End — Medium (Ravjot Singh)](https://ravjot03.medium.com/langsmith-for-agent-observability-tracing-langgraph-tool-calling-end-to-end-2a97d0024dfb)
- [Observability for AI Agents with Langfuse — Agentailor](https://blog.agentailor.com/posts/observability-tracing-ai-agents-langfuse)

### Payments & idempotency

- [Designing robust and predictable APIs with idempotency — Stripe Blog](https://stripe.com/blog/idempotency)
- [Idempotent requests — Stripe API Reference](https://docs.stripe.com/api/idempotent_requests)
- [Implementing Stripe-like Idempotency Keys in Postgres — brandur.org](https://brandur.org/idempotency-keys)
- [QR Codes in Payments — World Bank Fast Payments focus note (PDF)](https://fastpayments.worldbank.org/sites/default/files/2021-10/QR_Codes_in_Payments_Final.pdf)
- [EMVCo QR Codes specifications](https://www.emvco.com/emv-technologies/qr-codes/)

### Privacy & timeouts

- [Configure Microsoft Edge kiosk mode — Microsoft Learn](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-configure-kiosk-mode)
- [Kiosk idle timeout: what happens when they walk away? — Kiosk Marketplace](https://www.kioskmarketplace.com/blogs/kiosk-idle-timeout-what-happens-when-they-walk-away/)
- [Kiosk Software 2025 Guide — TouchWall](https://touchwall.us/blog/kiosk-software-complete-guide/)

### Trends 2025 — multimodal LLMs & edge ASR

- [Hello GPT-4o — OpenAI](https://openai.com/index/hello-gpt-4o/)
- [OpenAI Realtime + GPT-4o Vision: Build Multimodal Voice Agents — Skywork AI](https://skywork.ai/blog/agent/openai-realtime-gpt-4o-vision-build-multimodal-voice-agents-2025/)
- [VITA-1.5: Towards GPT-4o Level Real-Time Vision and Speech Interaction — arXiv](https://arxiv.org/html/2501.01957v1)
- [WhisperKit: On-device Real-time ASR with Billion-Scale Transformers — arXiv](https://arxiv.org/html/2507.10860v1)
- [Unlocking On-Device ASR with Whisper on Ryzen AI NPUs — AMD](https://www.amd.com/en/developer/resources/technical-articles/2025/unlocking-on-device-asr-with-whisper-on-ryzen-ai-npus.html)
- [Running Transcription Models on the Edge — Ionio](https://www.ionio.ai/blog/running-transcription-models-on-the-edge-a-practical-guide-for-devices)
- [2025 Edge Speech-to-Text Model Benchmark: Whisper vs. Competitors — Ionio](https://www.ionio.ai/blog/2025-edge-speech-to-text-model-benchmark-whisper-vs-competitors)
- [Local Whisper vs Cloud Transcription 2025 — Sotto](https://sotto.to/blog/whisper-local-vs-cloud)
