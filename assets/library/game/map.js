import sprites from './atlas.js'

// Native pixels. One floor tile is 16 × 16. Coordinates are shared by the
// three landings, both wings, stairways, solid furniture and actor feet.
export const TILE = 16
export const width = 720
export const height = 800
export const views = [
  [344,676,'north'], [152,559,'west'], [568,656,'east'],
  [348,501,'north'], [152,313,'south'], [604,303,'north'],
  [328,248,'west'], [132,132,'west'], [584,128,'east']
]

// Sprite origin, solid footprint, and a nearby starting point for review.
// The last reader speaks from behind a desk, across its front edge.
export const visitors = [
  {id:'nightReader', x:216,y:594, feet:[5,30,9,7], start:[243,635,'west']},
  {id:'student', x:126,y:517, feet:[6,27,7,4], start:[149,556,'west']},
  {id:'floorReader', x:130,y:650, feet:[3,10,24,8], start:[168,670,'west'], reach:25},
  {id:'sorter', x:624,y:618, feet:[3,22,8,8], start:[648,651,'west']},
  {id:'clubReader', x:46,y:236, feet:[6,20,18,11], start:[78,271,'west']},
  {id:'host', x:168,y:213, feet:[11,34,9,6], start:[168,258,'east']},
  {id:'archivist', x:624,y:225, feet:[1,15,15,30], start:[619,286,'north'], desk:true},
  {id:'windowReader', x:436,y:77, feet:[17,29,9,6], start:[442,120,'east']}
]

// [column, row, width, height] measured in tiles. The two flanking stairs
// start earlier than the main staircase on the middle landing.
const floors = [
  [1,6,42,3], [15,9,13,7], [17,16,9,6],
  [0,15,14,11], [29,15,14,11], [0,22,43,4],
  [15,26,13,7], [17,33,9,6],
  [0,32,14,11], [29,32,14,11], [0,39,43,4], [19,43,5,6]
]

export function buildMap(atlas) {
  const ground = document.createElement('canvas')
  ground.width = width
  ground.height = height
  const ctx = ground.getContext('2d')
  ctx.imageSmoothingEnabled = false
  const walk = new Uint8Array(width*height)
  const props = []
  const targets = []

  function mark(x,y,w,h,value=0) {
    for (let j=y; j<y+h; j++) walk.fill(value, j*width+x, j*width+x+w)
  }
  function box(x,y,w,h,color) {
    ctx.fillStyle = color
    ctx.fillRect(x,y,w,h)
  }
  function gradient(x,y,w,h,stops) {
    const paint = ctx.createLinearGradient(x,y,x,y+h)
    for (const [p,c] of stops) paint.addColorStop(p,c)
    box(x,y,w,h,paint)
  }
  function stamp(target,name,x,y,w=sprites[name][2],h=sprites[name][3]) {
    target.drawImage(atlas,...sprites[name],x,y,w,h)
  }
  function tiles(name,x,y,w,h) {
    const [, ,tw,th] = sprites[name]
    for(let j=y;j<y+h;j+=th) for(let i=x;i<x+w;i+=tw) {
      stamp(ctx,name,i,j,Math.min(tw,x+w-i),Math.min(th,y+h-j))
    }
  }
  function prop(name,x,y,footprint) {
    const [, ,w,h] = sprites[name]
    const [l,t,bw,bh] = footprint || [0,0,w,h]
    mark(x+l,y+t,bw,bh)
    props.push({name,x,y,depth:y+t+bh})
  }
  function shelf(x,y,n,kind='shelf') {
    for(let col=0;col<n;col++) prop(kind,x+48*col,y)
    targets.push({type:'shelf',x,y:y+sprites[kind][3],w:n*48})
  }
  function workstation(x,y) {
    prop('pc',x,y,[1,8,30,17])
    targets.push({type:'terminal',x,y:y+25,w:32})
  }
  function wall(x,y,w,h=80) {
    gradient(x,y,w,h,[[0,'#ad1653'],[.14,'#641034'],[.6,'#280a21'],[1,'#160a1e']])
    box(x,y,w,1,'#ffeafe')
    box(x,y+1,w,1,'#ff9bd3')
    box(x,y+2,w,2,'#e43187')
    box(x,y+h-1,w,1,'#341232')
  }
  function rug(x,y,w,h) {
    box(x,y,w,h,'#271335')
    ctx.strokeStyle='#1f102d'
    ctx.strokeRect(x+1.5,y+1.5,w-3,h-3)
    ctx.strokeStyle='#2e183c'
    ctx.strokeRect(x+2.5,y+2.5,w-5,h-5)
  }

  box(0,0,width,height,'#000')
  for (const rect of floors) {
    const [x,y,w,h]=rect.map(v=>v*TILE)
    mark(x,y,w,h,1)
    box(x-1,y-1,w+2,h+2,'#28254e')
    box(x,y,w,h,'#271336')
  }

  // Upper gallery. The northern wall behind the counter falls outside all
  // nine shots. Continue the adjacent dark panelling instead of adding exits.
  tiles('floor',16,96,672,48)
  tiles('floor',240,144,208,112)
  tiles('floor',272,256,144,32)
  rug(288,224,112,48)
  box(16,16,672,80,'#18081d')
  wall(272,0,160,96)
  for (let x=272;x<432;x+=16) box(x,6,1,90,'#18071b50')
  stamp(ctx,'westGlass',48,0)
  stamp(ctx,'endPane',432,0)
  stamp(ctx,'eastGlass',464,0)
  for(const first of [64,464]) {
    for(let i=0;i<3;i++) shelf(first+i*64,52,1,'shelfWindow')
  }
  prop('coffee',16,80,[0,16,32,16])
  workstation(656,102)
  for(const x of [292,380]) prop('servicePost',x,139)
  prop('receptionist',337,149,[2,13,12,5])
  prop('serviceCounter',292,167)
  targets.push({type:'reception',x:292,y:197,w:105})

  // Broad main stair and narrow staircases behind the two study areas.
  for (const y of [288,560]) {
    for(const x of [224,416]) {
      wall(x,y-16,48)
      stamp(ctx,'plaque',x+16,y+34)
    }
    tiles('step',272,y,144,64)
  }
  tiles('sideStep',192,320,32,32)
  tiles('sideStep',464,320,224,32)
  tiles('sideStep',192,560,32,64)
  tiles('sideStep',464,560,32,64)

  // Middle west: the occupied chair is part of the seated reader sprite.
  for (const x of [0,464]) {
    wall(x,160,224)
    for(let i=1;i<224;i+=3) box(x+i,211,1,29,'#5b17432a')
  }
  stamp(ctx,'board',51,187)
  workstation(192,230)
  prop('pinkSeat',30,260,[4,12,19,10])
  prop('purpleSeat',151,251,[2,13,18,8])
  prop('pillow',0,274,[1,7,18,9])
  prop('pillow',94,288,[1,7,18,9])
  prop('teaTable',81,267,[2,6,23,15])
  prop('tanSeat',36,295,[2,7,20,11])
  prop('redSeat',164,275,[1,7,21,12])
  prop('sideChair',22,287,[2,5,10,11])
  for (const [x,y] of [[49,285],[81,301],[129,294]]) prop('chair',x,y,[1,2,10,8])
  stamp(ctx,'bookRed',114,242)
  stamp(ctx,'bookBlue',210,259)
  stamp(ctx,'openBook',114,277)
  shelf(0,320,4)

  // Middle east: reference desk, with the ledger on the attendant sprite.
  workstation(464,230)
  shelf(496,192,2)
  stamp(ctx,'counterLeft',592,240)
  stamp(ctx,'counterMiddle',623,240,19,30)
  stamp(ctx,'counterRight',642,235)
  mark(592,240,80,30)
  prop('plant',672,237,[2,8,13,11])
  prop('pinkSeat',496,259,[4,12,18,10])
  prop('purpleSeat',552,298,[2,13,18,8])
  prop('pillow',464,302,[1,7,18,9])
  prop('pillow',655,288,[1,7,18,9])
  prop('pile',624,288,[2,5,12,11])
  prop('sideChair',502,375,[2,5,10,11])
  prop('table',528,368)
  shelf(592,336,2,'shelfShort')
  stamp(ctx,'wallGlass',704,240)

  // Central reading hall.
  tiles('floor',256,352,176,64)
  rug(288,352,112,64)
  tiles('floor',240,416,208,112)
  tiles('floor',272,528,144,32)
  prop('tanSeat',467,386,[2,7,20,11])
  for(const x of [256,400]) for (const y of [432,480]) prop('table',x,y)
  stamp(ctx,'cabinetLeft',304,469)
  stamp(ctx,'cabinetMiddle',336,469,24,22)
  stamp(ctx,'cabinetRight',360,469)
  mark(304,469,80,22)

  // Lower wings. Keep the narrow walkable aisles between rows of stacks.
  for(const x of [0,464]) {
    wall(x,432,224)
    box(x,480,224,32,'#1c0926')
  }
  for(const x of [0,496]) {
    shelf(x,464,4)
    shelf(x,560,4,'shelfFront')
  }
  for(const x of [192,464]) workstation(x,502)
  for(const [x,y] of [[32,544],[16,640],[96,656],[464,672],[512,656],[592,656],[624,672],[672,640]]) {
    prop('pile',x,y,[2,6,12,10])
  }
  prop('tanSeat',52,631,[2,8,19,10])
  prop('purpleSeat',119,632,[2,12,18,9])
  prop('redSeat',211,659,[2,8,19,10])
  stamp(ctx,'wallGlass',704,512)

  // Rebuild the ladder from the spacing of the unobstructed lower rungs.
  // It is a foreground object; the shelving behind it stays uninterrupted.
  prop('ladder',609,576,[0,64,16,9])

  const people = visitors.map(({id,x,y,feet,desk,reach=18})=>{
    prop(id,x,y,feet)
    const [dx,dy,w,h]=feet
    return {type:'visitor',id,x:Math.round(x+dx+w/2),y:y+dy+h,top:y,desk,reach}
  })

  // Entrance and the stairway leading out of the visible map.
  tiles('floor',256,624,176,64)
  tiles('floor',304,688,80,16)
  tiles('step',304,704,80,80)
  // The brass horn overhangs the cabinet. Only its base blocks the path.
  const player = {name:'gramophone',x:428,y:618,depth:654}
  props.push(player)
  mark(player.x+4,player.y+20,28,16)
  targets.push({type:player.name,x:player.x,y:player.depth,w:36})

  props.sort((a,b)=>a.depth-b.depth)
  function open(x,y) {
    return x>=0 && y>=0 && x<width && y<height && walk[y*width+x]===1
  }
  function canStand(x,y) {
    x=Math.round(x)
    y=Math.round(y)
    return open(x-4,y-1) && open(x+4,y-1) && open(x-4,y-5) && open(x+4,y-5)
  }
  // The interaction line is the front edge, not the top of a tall sprite.
  // This prevents reaching a bookcase through the back of the next aisle.
  function nearby(x,y) {
    // A reader within speaking distance takes priority over the bookcase
    // behind them. Restrict the archivist to the public side of the counter.
    const person=people.find(p=>p.desk
      ? Math.abs(x-p.x)<=23 && y>=p.y && y<=p.y+24
      : Math.hypot(x-p.x,y-p.y)<=p.reach)
    if (person) return person
    return targets.find(t=>{
      if (t.type==='gramophone') return x>=t.x-9 && x<=t.x+t.w+9 && y>=t.y-16 && y<=t.y+25
      return x>=t.x-5 && x<=t.x+t.w+5 && y>=t.y && y<=t.y+(t.type==='reception'?26:20)
    })
  }
  return {atlas,ground,props,stamp,canStand,nearby}
}
