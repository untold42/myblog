// Optional, offline game atlas build. Usage: node tools/library/pack.cjs <screenshots folder>
// Needs pngjs for the compiler only. Runtime uses the checked-in atlas.
const fs = require('node:fs')
const path = require('node:path')
const { PNG } = require('pngjs')
const dest = path.resolve(__dirname, '../../assets/library/game')
const artwork = path.resolve(__dirname, '../../static/library/game')
const ids = ['200005','200037','200115','200135','200215','200229','200246','200252','200300','203539','203530']
const files = fs.readdirSync(process.argv[2])
const shots = ids.map(id => {
  const file = files.find(name => name.endsWith(' ' + id + '.png'))
  if (!file) throw Error('Missing view ' + id)
  return PNG.sync.read(fs.readFileSync(path.join(process.argv[2], file)))
})

// All coords below are in a common 16 px tile space. These are the source
// screen coordinates of the centre of pixel (0,0) for each of the nine views.
const centers = [[-1100,-3284],[47,-2587],[-2438,-3161],[-1129,-2237],[46,-1115],[-2675,-1063],[-1006,-722],[172,-20],[-2534,1]];

const sheet = new PNG({width:512,height:384})
const sprites = {}
let left = 0, top = 0, next = 0

function pack(name, view, x, y, width, height, {mask, gain=1, lookup, origin=centers[view-1], pitch=6}={}) {
  if (left + width > sheet.width) { left = 0; top = next }
  if (top + height > sheet.height) throw Error(name + ' overflows sheet')
  const src = shots[view-1]
  const [dx,dy] = origin
  for (let j=0;j<height;j++) for (let i=0;i<width;i++) {
    if (mask && !mask(i,j)) continue
    const [u,v] = lookup ? lookup(i,j) : [i,j]
    const sx = Math.floor((x+u)*pitch+dx), sy = Math.floor((y+v)*pitch+dy)
    if (sx<0 || sy<0 || sx>=src.width || sy>=src.height) throw Error('Bad sample: '+name)
    const srcIndex = (sy*src.width+sx)*4
    const index = ((top+j)*sheet.width+left+i)*4
    for(let channel=0;channel<3;channel++) {
      sheet.data[index+channel] = Math.min(255, Math.round(src.data[srcIndex+channel]*gain))
    }
    sheet.data[index+3]=255
  }
  sprites[name]=[left,top,width,height]
  left+=width+1
  next=Math.max(next,top+height+1)
}

// Start the repeating part at the first shelf on each side. Both wings
// have 48px shelves spaced 64px apart, but their end panes are different.
const paneMask = (x,y) => y<52 || x%64>=48
const westPane = (x,y) => [x,Math.max(y,5)]
pack('westGlass',8,48,0,224,96,{lookup:westPane,mask:(x,y)=>x<16 || x>=208 || paneMask(x-16,y)})
// The reader obscures the bottom of the first east pane. Replace the
// complete pane up to its mullion with the unobstructed west end pane.
pack('endPane',8,240,0,32,96,{lookup:westPane})
pack('eastGlass',9,464,0,192,96,{mask:paneMask})
pack('wallGlass',6,704,240,16,160,{gain:1.85})
pack('shelf',2,144,560,48,80)
pack('shelfFront',3,496,560,48,80,{gain:1.06})
pack('shelfShort',6,592,336,48,64,{gain:1.08})
pack('shelfWindow',8,64,52,48,60)
pack('ladder',3,609,576,16,73,{
  mask:(i,j)=>i<3 || i>=14 || j%6<3,
  lookup:(i,j)=>[i,j<42 ? 42+j%6 : j]
})
pack('floor',4,368,448,16,16)
pack('step',1,320,576,32,8,{gain:1.12})
pack('sideStep',3,472,568,16,8,{gain:1.12,lookup:(_,y)=>[9,y]})
pack('plaque',1,240,594,16,13,{gain:1.4})
pack('coffee',8,16,80,32,32,{gain:1.6})
pack('pc',5,192,230,32,26,{gain:1.4,mask:(x,y)=>y>=10 ? x>0 && x<31 : (x>=7&&x<=18&&y>0)||(x>=21&&x<=25)})
pack('table',4,256,432,32,32,{gain:1.24})
pack('cabinetLeft',4,304,469,32,22)
pack('cabinetMiddle',4,320,469,16,22)
pack('cabinetRight',4,360,469,24,22)
pack('servicePost',7,292,139,17,44,{gain:1.15})
pack('serviceCounter',7,292,167,105,30,{gain:1.15})
pack('board',5,51,187,122,44,{lookup:(i,j)=>[i>115 && j>38 ? 110 : i,j]})
pack('counterLeft',6,592,240,31,30)
pack('counterMiddle',6,621,240,2,30)
pack('counterRight',6,642,235,30,35)
pack('plant',6,672,237,16,20,{gain:1.6,mask:(x,y)=>x>1&&x<14&&y>1&&y<18})
pack('pile',3,512,656,16,16)
pack('bookRed',5,114,242,13,15)
pack('bookBlue',5,210,259,13,13,{gain:1.42,mask:(x,y)=>x>0&&x<12&&y>0&&y<12})
pack('openBook',5,114,277,10,10,{mask:(x,y)=>x>=(y<6?3:0)&&x<=(y<6?9:8)})
pack('teaTable',5,81,267,28,22)
pack('chair',5,49,285,12,10,{gain:1.25,mask:(x,y)=>y>=2&&x>=2&&x<11&&(y<8||x===3||x===9)})
pack('sideChair',5,22,287,13,17,{gain:2.2,mask:(x,y)=>y>=2&&x>=1&&x<10&&(y<10||Math.abs(x-6)<(y>=14?3:2))})
pack('pillow',5,94,288,20,18)
pack('purpleSeat',5,151,251,24,22,{mask:(x,y)=>y<16?x>=Math.max(1,12-y*1.6)&&x<21: x>1&&x<20})
pack('pinkSeat',5,30,260,26,23,{gain:1.45,mask:(x,y)=> {
  const from=[10,8,7,6,5,4,4,4,3,3,3,3,4,4,5,5,6,6,6,5,7,10]
  const to=[13,14,15,16,17,18,19,21,22,23,23,23,23,23,23,22,21,21,22,21,20,18]
  return x>=from[y] && x<=to[y]
}})
pack('redSeat',5,164,275,24,20)
pack('tanSeat',5,36,295,25,19,{gain:1.3, mask:(x,y)=>Math.abs(x-11)<=[5,7,8,8,8,8,8,8,8,8,8,8,9,10,10,10,8,6][y]})

// Complete poses, never slices shifted at runtime. The boot rows start
// inside the coat hem so there is no transparent seam when a leg lifts.
// '.' = transparent, 'x' = shaded leg, 'o' = lit leg. Facing east mirrors
// the side gait, but leaves the original hat, bulb and scarf untouched.
const boots = {
  north: [
    ['..oo..oo..','..xx..xx..'],
    ['.ooo..xx..','.oo.......','.xx.......'],
    ['..xx..ooo.','.......oo.','.......xx.']
  ],
  south: [
    ['.oo....oo.','.xx....xx.'],
    ['.oo....xx.','.oo.......','.xx.......'],
    ['.xx....oo.','.......oo.','.......xx.']
  ],
  side: [
    ['....xxoo...','....xxoo...','....xoo....'],
    ['...oo..xx..','..oo....xx.','.oo.....xx.','ooo........'],
    ['...xx.ooo..','..xx...oo..','.xx.....oo.','........ooo']
  ]
}
// Close diagonal-only contacts at the whiskers and scarf with the nearest
// matching colour, without sampling the surrounding library. [x,y,sourceX]
const joins = {
  north:[[8,19,9],[6,29,7],[25,29,24]],
  south:[[8,20,9],[23,20,22]],
  west:[[23,18,22],[21,20,19]],
  east:[[9,18,10],[11,20,13]]
}
function actor(name,view,x,y,start,rows) {
  const ranges=rows.trim().split(/\s+/).map(s=>s.split(',').map(p=>p.split('-').map(Number)))
  const side = name==='east' || name==='west'
  const legs = side ? boots.side : boots[name]
  const hem = side ? 29 : 30
  for (const [index,suffix] of ['', 'A', 'B'].entries()) {
    const id = name+suffix
    pack(id,view,x,y,32,36,{mask:(u,v)=>ranges[v-start]?.some(([a,b])=>u>=a&&u<=b)})
    const [sx,sy] = sprites[id]
    for (const [to,row,from] of joins[name]) {
      const base = ((sy+row)*sheet.width+sx)*4
      sheet.data.copy(sheet.data,base+to*4,base+from*4,base+from*4+4)
    }
    legs[index].forEach((row,j)=>{
      for (let i=0;i<row.length;i++) {
        if (row[i]==='.') continue
        const px = name==='east' ? 21-i : 11+i
        const offset=((sy+hem+j)*sheet.width+sx+px)*4
        if (sheet.data[offset+3]) continue // the light and scarf stay in front
        sheet.data.set(row[i]==='o' ? [91,17,66,255] : [63,13,51,255],offset)
      }
    })
  }
}
actor('north',1,328,644,5,`
7-10,21-24 7-24 7-24 7-24 7-24 8-23 8-23 6-25 6-25
8-23 8-23 6-25 7-24 8-24 7-7,9-22,24-24 9-9,11-20,22-22
12-19 11-20 11-20 11-20 10-21 8-22 8-23 7-24 7-24
6-6,8-8,10-11,21-21,23-23,25-25`)
actor('south',5,136,280,6,`
7-10,21-24 7-24 7-24 7-24 7-24 8-23 8-23 6-25 6-25
8-23 8-23 6-25 7-24 8-23 7-7,9-22,24-24 9-9,11-20,22-22
11-20 11-20 11-20 10-21 9-22 8-23 7-24 7-24 6-25
6-6,8-10,14-19,21-21,23-23,25-25`)
actor('west',7,312,216,3,`
15-17 13-17,20-24 10-24 10-24 8-24 8-24 8-23 8-23
6-25 6-25 7-23 7-23 9-25 9-24 9-23 9-22,24-24 10-21
10-19,22-22 8-19 6-20 5-21 5-22 5-26 5-25 5-26
6-19,22-25 7-13,23-23,25-25`)
actor('east',3,552,624,3,`
15-17 8-11,14-18 8-21 8-21 8-23 8-23 9-23 9-23
7-26 7-26 9-25 9-25 7-23 8-23 9-23 8-8,10-23 11-22
10-10,13-22 13-23 12-25 11-26 9-27 6-27 7-27 5-27
7-10,13-26 7-7,9-9,19-25`)

// The original front desk view contains the operator above the counter.
pack('receptionist',7,337,149,16,18,{gain:1.15,mask:(x,y)=>{
  if (y<4) return x===2 || x===13
  if (y<12) return (x>=2 && x<=13) || (y>=6 && y<=9 && (x===1 || x===14))
  if (y===12) return x>=5 && x<=11
  return x>= (y<15 ? 4 : 2) && x<=(y<14 ? 12 : 13)
}})

// Each dialogue portrait is 48 native pixels across, displayed at 224px
// in the two supplied captures. Keep the speaker silhouette, not the text.
function portrait(name,view,x,y,silhouette) {
  const pitch=224/48
  const ranges=silhouette.trim().split(/\s+/).map(row=>row.split(',').map(run=>run.split('-').map(Number)))
  if(ranges.length!==48) throw Error('Expected 48 portrait rows for '+name)
  pack(name,view,0,0,48,48,{
    pitch,origin:[x+pitch/2,y+pitch/2],
    mask:(i,j)=>ranges[j].some(([a,b])=>i>=a && i<=b)
  })
}
portrait('robotFace',10,1157,39,`
0-1,41-44 0-1,42-44 1-2,42-44 1-2,42-44 1-2,42-44 2-3,43-44
2-3,43-44 3-4,43-44 3-4,43-44 4-5,43-44 4-5,7-41,43-44 4-5,7-44
5-6,7-45 5-6,7-45 7-45 7-45 7-44 7-46
7-46 4-46 4-46 4-46 4-46 4-46
4-46 4-46 4-46 4-46 4-46 4-44
7-44 7-43 7-43 7-42 7-41 7-41
16-32 16-32 16-32 8-10,13-35 8-10,13-35,39-42 7-10,13-35,38-43
7-10,13-35,38-43 6-10,13-35,38-44 6-10,13-35,37-44 6-10,13-35,37-44 5-10,13-35,37-44 5-10,13-35,37-44`)
portrait('nikoFace',11,1175,55,`
8-47 8-47 7-47 7-47 6-47 6-47
6-47 5-47 5-47 5-47 4-47 4-47
4-47 3-47 0-47 0-47 0-47 0-47
0-2,4-47 4-45 4-46 4-46 4-45 4-45
4-45 0-2,5-5,8-45 0-5,9-44,46-47 0-7,9-47 2-47 5-47
8-45 8-44 5-47 3-7,10-47 2-6,9-46 2-4,8-13,15-46
7-13,16-45 6-9,11-12,15-46 6-8,11-12,15-47 6-7,12-47 12-47 12-47
11-46 13-45 15-44 16-44 15-45 14-46`)

// Use the unobstructed portions of the same nine room captures. Each row
// lists opaque pixel runs, inclusive. Keep page edges, the lectern and the
// occupied cushion with their readers so the pieces line up at native scale.
function reader(name,view,x,y,width,gain,rows) {
  const runs=rows.trim().split(/\s+/).map(row=>row.split(',').map(pair=>pair.split('-').map(Number)))
  pack(name,view,x,y,width,runs.length,{
    gain,mask:(u,v)=>runs[v].some(([lo,hi])=>u>=lo && u<=hi)
  })
}
reader('nightReader',2,216,594,20,1.1,`
3-6 5-14 4-15 3-16 3-16 2-16 2-16 2-2,4-17 4-17 4-18 4-16 5-16 6-13,17-17
8-12 4-4,7-13 4-14 4-14 3-14 3-14 3-14 3-13 3-13 3-13 8-13
8-13 7-13 7-13 7-12 7-12 7-12 7-11 7-10 8-10 8-9 7-8 6-8 7-7`)
reader('student',2,126,521,19,1,`
5-12 4-13 3-14 2-14 2-15 2-15 2-15 2-15 2-15 3-15 3-14 4-12 6-13
5-14 5-15 5-16 4-16 4-16 3-16 3-3,5-14 3-3,7-13 2-3,6-11 2-3,6-11
2-2,6-11 6-11 6-11 6-7,9-10 6-7,9-10 6-7,9-10 6-7,9-10 7-8,10-11`)
reader('floorReader',2,130,652,33,1.58,`
17-20 16-21 16-23 15-23 12-24 11-25 11-25 5-5,11-25 5-5,12-25
4-5,14-24 4-5,9-23 4-20,22-28 8-28 4-20,22-28 1-20,22-28 1-1,9-20,22-28
10-16,22-29 15-15,22-30 23-31 24-31`)
reader('sorter',3,624,618,15,1.22,`
5-5 5-5 5-5 2-11 2-12 2-13 2-13 2-13 2-13 2-13 2-11 5-8
2-11 3-13 3-13 3-13 1-13 1-13 1-13 3-10 3-10 3-10 3-4,8-9 3-4,8-9
3-5,8-10 3-5,8-10 3-5,8-10 3-5,8-10 3-5,8-10 3-5,8-10`)
reader('clubReader',5,46,236,30,1.26,`
13-20,24-25 12-21,23-23 9-9,11-22 9-23 10-23 9-23 9-23 9-23 10-22 11-22
10-10,12-22 7-22 7-24,26-27 6-25 5-25 5-25 5-24 5-23 5-23 5-24 5-24
5-25 5-27 5-24 5-23 6-22 8-21 8-20 6-22 7-21 10-19`)
reader('host',5,168,213,26,1.33,`
22-23 21-24 20-24 12-19,21-23 11-21 10-21 9-21 9-21 10-21 10-21 10-21
10-21 10-21 3-6,11-20 5-8,12-19 8-9,11-20 9-20 8-20 8-20 8-20
7-21 7-21 8-21 10-21 12-21 12-20 12-19 12-18 12-18 12-13,17-18
12-13,17-18 12-13,17-18 12-13,17-18 12-13,17-18 12-13,17-18 12-13,17-18
12-13,17-18 12-13,17-18 12-13,17-18 11-13,16-18`)
reader('archivist',6,624,225,18,1.05,`
4-5 3-8 3-10 3-12 2-14 2-14 2-14 2-14 2-14 2-14 3-14 3-14
3-4,7-13 7-12 7-8 4-11 4-12 3-12 3-12 2-12 2-13 2-14 2-13 2-13
2-13 2-5,11-13 2-5,11-13 1-16 1-16 1-16 0-16 1-16 0-17 0-17 0-17 8-10`)
reader('windowReader',9,436,77,28,1.85,`
18-24 17-25 16-26 15-26 15-26 15-26 15-26 15-26 16-26 17-26 17-24
18-24 18-24 7-8,17-24 6-9,14-16,18-24 5-10,14-24 6-24 7-24
8-10,13-24 9-9,14-24 15-24 17-24 18-23 18-23 18-23 18-24 19-20,22-24
19-20,22-24 19-20,22-24 19-20,22-24 19-20,22-24 19-20,22-24 19-20,22-24
19-20,23-24 18-20,22-23`)

fs.mkdirSync(dest,{recursive:true})
// Six pixels per corner and one stretchable edge pixel. Skip the page
// indicator in the middle of the lower border; it is drawn by the UI.
const frame = new PNG({width:13,height:13})
const dialogue = shots[9]
for (let j=0;j<13;j++) for (let i=0;i<13;i++) {
  const x = Math.floor((i+(i>6?291:0)+.5)*224/48)
  const y = Math.floor((j+(j>6?51:0)+.5)*224/48)
  const from = (y*dialogue.width+x)*4
  dialogue.data.copy(frame.data,(j*13+i)*4,from,from+4)
}
fs.writeFileSync(path.join(artwork,'frame.png'),PNG.sync.write(frame))
fs.writeFileSync(path.join(dest,'atlas.png'), PNG.sync.write(sheet))
const coords = Object.entries(sprites).map(([k,v])=>'  '+k+': '+JSON.stringify(v)).join(',\n')
fs.writeFileSync(path.join(dest,'atlas.js'), '// Generated by tools/library/pack.cjs\nexport default {\n'+coords+'\n}\n')
console.log(Object.keys(sprites).length,'sprites;',next-1,'of',sheet.height,'rows')
