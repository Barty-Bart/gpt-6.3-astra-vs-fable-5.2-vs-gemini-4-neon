# Review of the first cut and changes in the revised master

The first cut met the technical delivery targets. Its biggest weakness was the order of events on screen. A viewer could reasonably infer that DNS forwarded the request and that the response had to wait for the worker.

| Time in the new cut | Weakness in the first cut | Revision |
| --- | --- | --- |
| 3–7 s | The same orange parcel went from browser to DNS to edge. | A teal lookup goes to DNS and returns to the browser. The orange price request then takes a separate path to the CDN. |
| 10–14 s | It was hard to see which API server the dial picked. | The dial settles before dispatch. A wider shot connects the balancer to three servers, with a raised mint face and orange trim on the selected server. |
| 14–19 s | The chain of tracks implied Redis queried PostgreSQL. | A miss signal returns to the API. A separate track carries the database lookup past the cache. |
| 19–27 s | The worker finished before the response even started. The new job was indistinguishable from older jobs. | A split screen follows the response and the orange job concurrently. The browser gets the price at 24.3 s, while the job is still on the conveyor. The worker prints its receipt afterward. |
| 27–30 s | The general closing slogan repeated the premise. Equipment at the margins competed with the product. | The tracks retract, the browser fills the closing shot, and the voice and type land together on “Respond now. Log later.” |
| Throughout | Some effects used approximate offsets. The earlier verification only tested speech timing. | Travel, interaction and worker cues drive the animation and sound. The verification script checks every frame timestamp and compares the encoded stereo signal against the effects stem at each sample trigger. |
| Rebuild | Long Chromium sessions could exhaust temporary PNG storage. | The renderer limits outstanding transfers, releases page resources every 120 frames, checks upload results and retries an interrupted batch. |

The example assumes an uncached DNS lookup, a CDN that forwards this price request to the origin, and a miss in the API's cache. The logging queue lets the API respond independently of the worker. The film compresses network and application processing into a visual sequence.

Quality control uses extracted frames, decoded audio measurements and local speech recognition. Direct audiovisual playback was unavailable.
