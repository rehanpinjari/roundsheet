# Roundsheet

A concept for field collections: one visit travels from an officer's phone to a branch queue and back.
"Roundsheet" is a made-up name and all data is sample data. Not affiliated with any lender or software company.

![Officer's phone beside the branch queue](docs/side-by-side.png)

## The problem

Five public reviews of four field collection apps pointed to one idea: officers cannot trust that what they recorded is what got saved, or see where it is now. **This is a hypothesis, not a finding.** No officer or branch staff member has been interviewed or has tested it.

## What the design does about it

| Decision | Why |
|---|---|
| The record always says where it is: saved on phone, sending, waiting for branch check, verified or sent back. | So nobody has to guess. |
| Offline and failed sends keep the entry and say it is not sent. A retry reuses the visit ID. | No lost work, no second record. |
| Switching from a paid outcome to an unpaid one asks before removing the amount. | A typed amount is never cleared silently. |
| Nothing is sent before a review screen. No finish time is promised. | |
| Cash cannot be verified until it is marked received. Verify and Mark cash received can be undone. | A wrong press should not be final. |
| Status is always written, never colour alone. The flow works by keyboard. | Aim: WCAG 2.2 AA. |

| Amount | Asking first | Undo |
|---|---|---|
| ![Amount entry](docs/amount.png) | ![Remove amount question](docs/remove-amount.png) | ![Verified with Undo](docs/verified-undo.png) |

## Run it

```
npm install
npm start
```

React, TypeScript and Vite. No backend: the "server" is your browser's storage, so two tabs stay in step but two devices do not. The app makes no external requests.

```
npm test        # Playwright, using Microsoft Edge (PW_CHANNEL=chrome for Chrome)
npm run lint    # design system lint
```

## Design system

Built on [Lime](https://design.how/systems/lime) by design.how ([MIT](https://github.com/arla6ka/design.how)), with two local changes: the font is bundled, and rupees use Indian grouping. Lime is made for consumer apps, so its tabs, segmented control and toast button are smaller than the 44 px target this brief set.

## What is guessed or unfinished

- The branch workflow is a guess, with no evidence from branch staff.
- A receipt is assumed to need the server.
- Over-payment is blocked, which may be wrong.
- Cheque numbers and UPI references are not captured.
- Not tried on a real phone, with a screen reader, or outside Microsoft Edge.

## Questions for engineering

Can a receipt be issued offline? Can receipt and feedback be one submit? How are duplicate payments prevented on retry? Who verifies, and how long does it take? Are advance payments allowed? What does the officer see today when sync fails?

## Credits

Concept by Rehan Pinjari. Built with AI assistance (Claude Code).
