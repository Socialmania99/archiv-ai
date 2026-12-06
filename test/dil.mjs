import assert from 'node:assert/strict';
await import('../content/dil.js');
const CV = globalThis.CV;
const src = `## 8. Full episode generation requirements

{@body const [minutes,setMinutes]=DIL.useState("23")}
{@body const [duration,setDuration]=DIL.useState(5)}
{@body const [attempts,setAttempts]=DIL.useState(3)}
{@body const clips=Math.ceil((Math.max(0,Number(minutes)||0)*60)/duration)}
<card gap={3}>
<title>AI video generation calculator</title>
<caption>Estimate the workload for a complete episode.</caption>
<label>Episode duration (minutes)</label>
<input inputType="number" value={minutes} onChange={setMinutes}/>
<row justify="between">
<label>Average clip duration</label>
**{duration} seconds**
</row>
<slider min={3} max={15} step={1} value={duration} onChange={setDuration}/>
<row justify="between">
<label>Generation attempts per clip</label>
{attempts}
</row>
<slider min={1} max={5} step={1} value={attempts} onChange={setAttempts}/>
<divider/>
- <caption>Estimated clips</caption> <title size="2xl" tabularNums={true}>{clips}</title>
- <caption>Total AI generations</caption> <title size="2xl" tabularNums={true}>{clips*attempts}</title>
- <caption>Final video duration</caption> <title size="lg">{Number(minutes)||0} min</title>
- <caption>Generated footage workload</caption> <title size="lg">{(clips*attempts*duration/60).toFixed(1)} min</title>
</card>

9. Recommended final solution`;
assert.ok(CV.hasDil(src));
const out = CV.dilToText(src);
console.log(out);
assert.equal(out, `## 8. Full episode generation requirements

**AI video generation calculator**

Estimate the workload for a complete episode.

Episode duration (minutes): 23

Average clip duration: 5 seconds

Generation attempts per clip: 3

Estimated clips: 276

Total AI generations: 828

Final video duration: 23 min

Generated footage workload: 69.0 min

9. Recommended final solution`);
assert.ok(!CV.hasDil('plain **text** with {braces} and <b>html</b>'));
console.log('DIL PASSED');
