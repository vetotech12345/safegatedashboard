import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
const [dir, tmp, src, name, w, h, start, secs, fps] = process.argv.slice(2)
const outDir = `${tmp}/frames-${name}`; mkdirSync(outDir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] })
const p = await b.newPage(); p.setDefaultTimeout(600000)
writeFileSync(`${tmp}/fr.html`, `<video id=v muted preload=auto src="file://${dir}/${src}"></video><canvas id=c width=${w} height=${h}></canvas>`)
await p.goto('file://' + tmp + '/fr.html')
await p.exposeFunction('save', (i, data) => writeFileSync(`${outDir}/f${String(i).padStart(4, '0')}.jpg`, Buffer.from(data.split(',')[1], 'base64')))
const n = await p.evaluate(async ([start, secs, fps]) => {
  const v = document.getElementById('v'), c = document.getElementById('c'), x = c.getContext('2d')
  await new Promise(r => { if (v.readyState >= 1) r(); else v.onloadedmetadata = r })
  const total = Math.round(secs * fps)
  for (let i = 0; i < total; i++) {
    v.currentTime = start + i / fps; await new Promise(r => v.onseeked = r)
    const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s
    x.drawImage(v, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh)
    await window.save(i, c.toDataURL('image/jpeg', 0.92))
  }
  return total
}, [+start, +secs, +fps])
console.log(name, n, 'frames'); await b.close()
