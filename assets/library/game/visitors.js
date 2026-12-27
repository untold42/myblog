import sprites from './atlas.js'

const shortTitles = {
  'frutiger-aero':'Frutiger Aero 与千禧',
  dingzhen:'丁真宇宙',
  persona5:'Persona 5'
}

// Each visitor advances through two independent decks. Asking a follow-up
// never consumes the next conversation. Keep working when storage is denied.
export function createDecks(readers,sources) {
  const memory = new Map()
  return (id, requested) => {
    const reader = readers[id]
    const key = 'library.talk.' + id
    let cursor = memory.get(id)
    if (!cursor) {
      try { cursor = JSON.parse(sessionStorage.getItem(key)) } catch {}
      cursor = { chat:0, notes:0, next:reader.first, ...cursor }
      memory.set(id,cursor)
    }
    const notes = reader.notes.filter(note=>sources[note.post])
    const kind = notes.length && (requested || cursor.next)==='notes' ? 'notes' : 'chat'
    const pool = kind==='notes' ? notes : reader.chat
    const i = Number.isSafeInteger(cursor[kind]) && cursor[kind]>=0 ? cursor[kind]%pool.length : 0
    cursor[kind] = (i+1)%pool.length
    cursor.next = kind==='chat' ? 'notes' : 'chat'
    try { sessionStorage.setItem(key,JSON.stringify(cursor)) } catch {}

    const story = pool[i]
    return {
      ...story,
      canDiscuss:notes.length>0,
      topic:story.post ? '《'+shortTitles[story.post]+'》' : '',
      href:story.post ? sources[story.post]+'#'+encodeURIComponent(story.section) : ''
    }
  }
}

// Crop on native pixel boundaries and use integer scaling. Floor readers
// and the club host are off-centre in their world sprites.
export function visitorPortrait(ctx,atlas,id) {
  const [x,y,width,height]=sprites[id]
  const dx=({floorReader:8,clubReader:4,host:2,windowReader:4})[id] || 0
  const w=Math.min(24,width-dx), h=Math.min(24,height)
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(atlas,x+dx,y,w,h,24-w,24-h,2*w,2*h)
}
