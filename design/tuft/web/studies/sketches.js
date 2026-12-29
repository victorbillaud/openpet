function fill(c, color, d) {
  c.fillStyle = color
  c.fill(new Path2D(d))
}
function disk(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
function star(c, x, y, r) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  fill(
    c,
    "#fff2c7",
    "M0 -1Q.12 -.1 .88 0Q.1 .1 0 1Q-.12 .1 -.88 0Q-.11 -.12 0 -1"
  )
  c.restore()
}
function background(c, color) {
  c.fillStyle = color
  c.fillRect(0, 0, 120, 120)
}
function sun(c) {
  background(c, "#ffce98")
  disk(c, 72, 48, 25, "#fff5cf")
  fill(c, "#f69e68", "M-1 67 Q18 53 48 59 C78 64 101 49 121 46 V121H-1Z")
  fill(c, "#df7549", "M-1 57 C41 67 96 91 121 87 V121H-1Z")
  fill(c, "#af5140", "M-1 99 C35 103 80 67 121 74 V121H-1Z")
  fill(c, "#843b37", "M-1 91 C38 87 85 109 121 104 V121H-1Z")
}
function moon(c) {
  background(c, "#454581")
  fill(c, "#ffedb3", "M66 22 A30 30 0 1 0 91 61 C70 68 48 43 66 22Z")
  for (const [x, y, r] of [
    [22, 28, 5.6],
    [90, 30, 6],
    [76, 43, 3.8],
    [16, 70, 3.6],
    [100, 72, 3.6],
  ])
    star(c, x, y, r)
  for (const [x, y] of [
    [34, 51],
    [109, 48],
    [42, 16],
    [57, 91],
  ])
    disk(c, x, y, 1.42, "#e3e3ff")
  fill(c, "#7571ac", "M-1 89 Q17 74 42 89 C79 111 101 87 121 85V121H-1Z")
  fill(c, "#292d59", "M-1 105C43 109 67 83 92 94Q113 102 121 93 V121H-1Z")
}
function boat(c) {
  background(c, "#c7e9e9")
  disk(c, 88, 31, 14, "#fff3c9")
  fill(c, "#60b6bf", "M-1 72C30 69 60 79 87 72Q111 68 121 73V121H-1Z")
  fill(c, "#eb704c", "M54 19V70H18Z")
  fill(c, "#fffff5", "M60 32V70H91Z")
  fill(c, "#183c53", "M13 74H100L87 90H30Z")
  fill(c, "#2c8798", "M-1 87C19 83 34 92 58 87S103 82 121 87V121H-1Z")
  fill(c, "#236276", "M-1 104 C29 98 57 112 90 104Q110 99 121 106V121H-1Z")
  c.beginPath()
  c.moveTo(67, 95)
  c.lineTo(85, 95)
  c.moveTo(19, 98)
  c.lineTo(35, 98)
  c.strokeStyle = "#a1ded9"
  c.lineWidth = 2.5
  c.lineCap = "round"
  c.stroke()
}
const renderers = { sun, moon, boat }
function draw(c, name, x, y, size) {
  c.save()
  c.translate(x, y)
  c.scale(size / 120, size / 120)
  c.beginPath()
  c.roundRect(0, 0, 120, 120, 15)
  c.clip()
  renderers[name](c)
  c.restore()
}

export { draw }
