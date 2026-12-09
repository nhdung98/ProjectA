# Demo script

## Before you start

```sh
cd ~/ProjectA && .venv/bin/python -m uvicorn app.api:app --port 8000
```

Open <http://127.0.0.1:8000/tour>, press **F** for full screen. Leave the terminal running.

- If nothing moves, turn off **Reduce motion** (macOS System Settings, Accessibility).
- There are no buttons on screen. Keys: **→** or **Space** next, **←** back, **Home** restart, **A** auto-play on or off, **F** full screen, **Esc** leave full screen, then **Esc** again to exit. A presentation clicker also works.
- To jump to a step, move the pointer to the bottom edge and click the timeline.
- Mouse: **move** to look around, **drag** to turn the scene all the way, **scroll** to come closer or move away, **double-click** to reset. Moving to the next step resets it too.
- Points move away from a moving pointer. The pointer hides when the mouse rests. For the cleanest picture, leave the mouse near the middle.
- If it stutters on an older laptop, close other browser tabs and apps.
- Give each step about three seconds to finish moving before you talk about its picture.
- Steps 2, 7 and 10 have a light pastel gradient background. Check them on the projector before the demo.
- After the website is rebuilt, reload the page (Cmd+R). An open tab keeps showing the old version.

## Put it online

```sh
~/ProjectA/.tools/share-demo.sh
```

- Address: <https://sarcoma.realestzan.com> (presentation: <https://sarcoma.realestzan.com/tour>).
- Anyone with the address can open it while the script runs. **Ctrl+C**, or closing the window, takes it offline.
- Keep the Mac plugged in, online, with the lid open.
- The script also serves the local address, so you don't need the command above as well. Presenting from this Mac, use the local address: it doesn't depend on the internet.
- When the project is over: run `cloudflared tunnel delete sarcoma-demo`, remove the `sarcoma` DNS record in the Cloudflare dashboard, and delete the `~/.cloudflared` folder.

## What to say

| Step | Say |
| --- | --- |
| 1. Question | "Sarcomas are rare cancers. We ask whether gene activity alone can tell six types apart." |
| 2. One tumour | "One tumour sample is 20,531 numbers, one per gene. The most active ones are in the centre." |
| 3. Levels | "Here are the same numbers gene by gene. Higher means more active." |
| 4. Selection | "Most genes don't help, so the model keeps 150 that differ most between types." |
| 5. Inside | "A sample goes through five steps, and comes out as one of six labels. We show no probability." |
| 6. Patients | "These are all 254 patients, with similar ones close together. It's a picture, not the model." |
| 7. Subtypes | "The types are very uneven: 104 patients in the largest, 9 in the smallest." |
| 8. Overlap | "MFS and UPS look alike, so we expect mistakes there." |
| 9. Testing | "To measure fairly, every patient is predicted by a model that never saw them." |
| 10. Mistakes | "These are the errors from one test run. MFS is our weak spot." |
| 11. Compared | "We tried 14 setups. Most gaps are too small to prove one is better." |
| 12. Score | "We report 0.75. The higher 0.77 was picked after seeing the results, so we don't quote it." |
| 13. Try it | Click **Open Predict**, then **Load example**. |

On the Predict page say: "These examples were used to train the model, so this shows the app working, not how accurate it is."

The shapes in the presentation (spiral, tunnel, balls) are only ways of arranging the data. They are not biological structures.

## Likely questions

| Question | Answer |
| --- | --- |
| Can doctors use it? | No. It learned from 254 patients and has not been tested on outside data. |
| Is 0.75 the share it gets right? | No. It is macro-F1, a score from 0 to 1 where all six types count equally. |
| Why pipeline 3? | The rule set in advance picks it at the main setting: the simplest model the data can't show is worse than the top one. |
| Are these results final? | The team has not reviewed this analysis run. Its scores match the Sprint 1 report. |
| Where is the data from? | TCGA-SARC, public and de-identified, downloaded from cBioPortal. |

## If something breaks

- Page blank or stuck: reload it. Check the terminal is still running.
- Presentation won't start: use the normal pages. **Overview** has the 3D map and **Results** has the scores.
- Earlier versions are saved in `.tools/backup-presentation-v1` (simpler), `-v2` (before mouse control), `-v3` (one dark background), `-v4` (plainer backgrounds) `-v5` (buttons on screen, straight sweep between backgrounds) and `-v6` (light beams in the backgrounds).
