// Share the same random pick on the illustrated desk and the full shelf.
export function bindRandomBook(link, urls) {
  if (!link || !urls.length) return
  window.addEventListener('pageshow', () => {
    const options = urls.length > 1 ? urls.filter(url => url !== link.dataset.last) : urls
    const pick = options[Math.floor(Math.random() * options.length)]
    link.href = pick
    link.dataset.last = pick
    link.hidden = false
  })
}
