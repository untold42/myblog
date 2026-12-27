// From the project root: hugo --minify && node tools/library/check-visitors.mjs public
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildMap, visitors, views, width, height } from '../../assets/library/game/map.js'
import { createDecks } from '../../assets/library/game/visitors.js'

const dir=process.argv[2] || 'public'
const html=readFileSync(join(dir,'index.html'),'utf8')
const script=html.match(/<script\b[^>]*\bid=["']?reader-stories["']?[^>]*>([\s\S]*?)<\/script>/i)
assert(script,'Missing reader data in the built homepage')
const {readers,sources}=JSON.parse(script[1])
assert.deepEqual(Object.keys(readers).sort(),visitors.map(v=>v.id).sort())

// Use the real collision and interaction code without a graphical context.
const context={
  fillRect(){}, strokeRect(){}, drawImage(){},
  createLinearGradient(){return {addColorStop(){}}}
}
globalThis.document={createElement:()=>({getContext:()=>context})}
const map=buildMap(null)
const visited=new Uint8Array(width*height)
const queue=[views[0][1]*width+views[0][0]]
visited[queue[0]]=1
for(const i of queue) {
  for(const j of [i-1,i+1,i-width,i+width]) {
    if(!visited[j] && map.canStand(j%width,Math.floor(j/width))) {
      visited[j]=1
      queue.push(j)
    }
  }
}
for (const [x,y] of views) assert(visited[y*width+x], 'Blocked viewpoint '+[x,y])
const draw=createDecks(readers,sources)
let chats=0, notes=0
for (const {id,start:[x,y]} of visitors) {
  assert(visited[y*width+x],id+' unreachable')
  assert.equal(map.nearby(x,y)?.id,id)
  const reader=readers[id]
  assert(reader.chat.length>0 && reader.notes.length>0,id+' missing conversation type')
  const seen={chat:new Set(),notes:new Set()}
  let kind=reader.first
  for(let turn=0;turn<2*Math.max(reader.chat.length,reader.notes.length);turn++) {
    const entry=draw(id)
    const deck=entry.post?'notes':'chat'
    assert.equal(deck,kind,id+' did not alternate')
    kind=kind==='chat'?'notes':'chat'
    if(seen[deck].size===reader[deck].length) continue
    for(const value of [entry.text,entry.ask,entry.reply]) {
      assert(typeof value==='string' && value.trim(),id+' missing line')
    }
    assert(!seen[deck].has(entry.text),id+' repeated dialogue')
    seen[deck].add(entry.text)
    if(!entry.post){chats++;continue}
    const {pathname,hash}=new URL(entry.href,'https://local.invalid/')
    const article=readFileSync(join(dir,pathname,'index.html'),'utf8')
    const headings=Array.from(article.matchAll(/<h[1-6]\b[^>]*\bid=["']?([^"'\s>]+)/ig),m=>m[1])
    assert(headings.includes(decodeURIComponent(hash.slice(1))),id+' missing section: '+entry.section)
    notes++
  }
  assert.equal(seen.notes.size,reader.notes.length)
  assert.equal(seen.chat.size,reader.chat.length)
}
assert.equal(notes,visitors.reduce((n,v)=>n+readers[v.id].notes.length,0))
console.log('PASS:',visitors.length,'reachable readers,',chats,'chats,',notes,'article links,',notes+chats,'follow-ups')
