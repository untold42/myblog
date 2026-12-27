import { music, toggleMusic } from '../library.js'
import { createDecks, visitorPortrait } from './visitors.js'

const commands = ['Enter','NumpadEnter','Space','KeyF','KeyZ']
const previous = ['ArrowUp','ArrowLeft','KeyW','KeyA']
const next = ['ArrowDown','ArrowRight','KeyS','KeyD']
const action = (label,run,key) => ({label,run,key})
const link = (label,href) => ({label,href})

export function createInterface({map, effects, freeze, toggleMap, toggleFullscreen, returnHome, draw}) {
  const root = document.getElementById('game-ui')
  const guide = document.getElementById('guide')
  const panel = document.getElementById('conversation')
  const options = document.getElementById('choices')
  const speech = document.getElementById('speech')
  const line = document.getElementById('line')
  const live = document.getElementById('spoken-line')
  const arrow = speech.querySelector('.more')
  const face = document.getElementById('portrait').getContext('2d')
  const speakerLabel = document.getElementById('speaker')
  const {readers,sources} = JSON.parse(document.getElementById('reader-stories').textContent)
  const nextStory = createDecks(readers,sources)
  const {site,author} = root.closest('main').dataset
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let dismissTimer, typing, complete, proceed, back
  let inPauseMenu=false
  let buttons=[], selected=0

  function controls() {
    clearTimeout(dismissTimer)
    guide.hidden=false
    guide.classList.remove('fading')
    dismissTimer=setTimeout(dismiss,7000)
  }

  function dismiss() {
    clearTimeout(dismissTimer)
    if (guide.hidden) return
    guide.classList.add('fading')
    dismissTimer=setTimeout(()=>{guide.hidden=true},250)
  }

  function clearPage() {
    inPauseMenu=false
    cancelAnimationFrame(typing)
    complete=proceed=null
    buttons=[]
    options.replaceChildren()
    speech.hidden=options.hidden=true
    panel.classList.remove('talking')
    live.textContent=''
  }

  function close() {
    clearPage()
    panel.hidden=true
    document.getElementById('library-game').focus({preventScroll:true})
    draw()
  }

  function open(label,cancel=close) {
    dismiss()
    guide.hidden=true
    if (panel.hidden) freeze()
    clearPage()
    panel.hidden=false
    panel.setAttribute('aria-label',label)
    panel.focus({preventScroll:true})
    back=cancel
  }

  function select(index) {
    buttons[selected]?.classList.remove('current')
    selected=(index+buttons.length)%buttons.length
    const item=buttons[selected]
    item.classList.add('current')
    item.focus({preventScroll:true})
    item.scrollIntoView({block:'nearest'})
  }

  function choices(items,title='',index=0) {
    if (title) {
      const heading=document.createElement('h2')
      heading.textContent=title
      options.append(heading)
    }
    buttons=items.map((item,i)=>{
      const button=document.createElement(item.href ? 'a' : 'button')
      button.textContent=item.label
      if (item.key) {
        const key=document.createElement('kbd')
        key.textContent=item.key
        button.append(key)
      }
      if (item.href) button.href=item.href
      else button.addEventListener('click',item.run)
      button.addEventListener('pointermove',()=>{ if (selected!==i) select(i) })
      options.append(button)
      return button
    })
    options.hidden=false
    select(index)
  }

  function menu(title,items,cancel=close,index=0) {
    open(title,cancel)
    choices(items,title,index)
  }

  function confirm() {
    if (complete) complete()
    else if (buttons.length) buttons[selected].click()
    else proceed?.()
  }

  // One confirm finishes the line. A second advances or accepts a choice.
  function say(speaker,message,after,topic='') {
    const visitor=readers[speaker]
    const name=visitor?.name || (speaker==='robot'?'前台机器人':'Niko')
    open(name)
    panel.classList.add('talking')
    speech.hidden=false
    arrow.hidden=true
    face.clearRect(0,0,48,48)
    speakerLabel.hidden=!visitor
    speakerLabel.textContent=topic ? name+'　·　'+topic : name
    if (visitor) visitorPortrait(face,map.atlas,speaker)
    else map.stamp(face,speaker+'Face',0,0)
    line.textContent=''
    live.textContent=speakerLabel.textContent+'　'+message
    complete=()=>{
      cancelAnimationFrame(typing)
      complete=null
      line.textContent=message
      if (Array.isArray(after)) choices(after)
      else {
        proceed=after
        arrow.hidden=false
      }
    }
    if (reduced.matches) return complete()
    const start=performance.now()
    let written=0
    function reveal(now) {
      const end=Math.max(1,Math.floor((now-start)/33))
      if (end>=message.length) return complete()
      if (end > written) {
        effects.type(message.slice(written,end))
        line.textContent=message.slice(0,end)
        written=end
      }
      typing=requestAnimationFrame(reveal)
    }
    reveal(start)
  }

  function talk(id,kind) {
    const story=nextStory(id,kind)
    const discuss=action(story.href?'换篇文章聊':'你在读什么？',()=>talk(id,'notes'))
    const chat=action(story.href?'随便聊聊':'再聊一句',()=>talk(id,'chat'))
    const leave=action('回头见',close)
    const next=story.canDiscuss ? [discuss,chat,leave] : [chat,leave]
    const read=story.href && link('翻到原文这一段',story.href)
    const ask=action(story.ask,()=>{
      say(id,story.reply,read ? [read,...next] : next,story.topic)
    })
    say(id,story.text,read ? [ask,read,...next] : [ask,...next],story.topic)
  }

  // Keep the shelf, both receptionist choices and the illustrated room
  // pointing at the same full Hugo catalogue.
  const shelf=document.querySelector('.spot.shelf')

  function terminals(cancel=close) {
    const entries=[]
    for (const game of document.querySelectorAll('#games article')) {
      const title='《'+game.dataset.title+'》'
      const play=game.querySelector('.launch')
      if (play) entries.push(link('开始游玩'+title,play.href))
      entries.push(link(title+'详情与设定',game.querySelector('a:not(.launch)').href))
    }
    entries.push(link('全部游戏 →',document.querySelector('#games .all').href),action('返回',cancel))
    menu('游戏终端',entries,cancel)
  }

  function reception() {
    const ask=[
      action('介绍一下这里吧',introduce),
      link('我想读文章',shelf.href),
      action('我想玩游戏',()=>terminals(reception)),
      action('我先自己逛逛',close)
    ]
    say('robot','[欢迎来到 '+site+'。]\n[这里是 '+author+' 的个人博客。有什么能帮你？]',ask)
  }

  function introduce() {
    say('niko','这里的书都是 '+author+' 写的吗？\n那边的电脑也可以用吗？',()=>{
      say('robot','[肯定。书架上有他的随笔和游戏评论。]\n[有一篇还写了千禧年的人们怎样想象未来。]',directions)
    })
  }

  function directions() {
    say('robot','[走近书架按 F，就能翻阅文章。]\n[电脑里有 '+author+' 做的游戏。要打开看看吗？]',[
      action('打开游戏终端',()=>terminals(directions)),
      link('先看看书架',shelf.href),
      action('再问一件事',reception),
      action('谢谢，再见',close)
    ])
  }

  function pauseMenu(index=0) {
    const entries=[
      action('继续探索',close,'Esc'),
      action('查看全图',()=>{close();toggleMap()},'M'),
      action(music.paused?'播放音乐':'暂停音乐',()=>{toggleMusic();close()},'B')
    ]
    entries.push(action(effects.enabled?'关闭音效':'开启音效',()=>{
      effects.toggle()
      pauseMenu(selected)
    }))
    if (document.fullscreenEnabled) entries.push(
      action(document.fullscreenElement?'退出全屏':'进入全屏',()=>{close();toggleFullscreen()},'U'))
    entries.push(action('操作提示',()=>{close();controls()},'H'),action('回到入口',()=>{close();returnHome()}))
    menu('图书馆',entries,close,index)
    inPauseMenu=true
  }

  function key(event) {
    const {code}=event
    if (event.repeat && !previous.includes(code) && !next.includes(code)) return
    if (code==='KeyU' && document.fullscreenEnabled) {
      if (inPauseMenu) close()
      toggleFullscreen()
    }
    else if (code==='Escape' || code==='KeyX' || code==='Backspace') back()
    else if (commands.includes(code)) confirm()
    else if (buttons.length) {
      if (previous.includes(code) || (code==='Tab' && event.shiftKey)) select(selected-1)
      if (next.includes(code) || (code==='Tab' && !event.shiftKey)) select(selected+1)
      if (code==='KeyB' || code==='KeyM' || code==='KeyH') {
        buttons.find(b=>b.querySelector('kbd')?.textContent===code.slice(3))?.click()
      }
    }
  }

  speech.addEventListener('click',()=>{ if (!buttons.length) confirm() })
  panel.addEventListener('click',event=>{ if (event.target===panel && !buttons.length) confirm() })
  root.hidden=false
  return {
    get active() { return !panel.hidden },
    controls,dismiss,key,pauseMenu,close,
    interact(target) {
      if (target?.type==='visitor') talk(target.id)
      if (target?.type==='reception') reception()
      if (target?.type==='shelf') shelf.click()
      if (target?.type==='terminal') terminals()
    },
    isConfirm:code=>commands.includes(code)
  }
}
