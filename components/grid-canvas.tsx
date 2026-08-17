'use client'

import { useEffect, useRef } from 'react'

const SPACING = 90 // 网格间距
const INFLUENCE = 140 // 鼠标影响半径
const PUSH = 30 // 推力峰值
const SPRING = 0.05 // 回弹刚度
const DAMPING = 0.85 // 阻尼
const GAP = 10 // 连线两端留白
const MIN_SEG = 20 // 短于此长度的连线不画

type Node = { restX: number; restY: number; x: number; y: number; vx: number; vy: number }

/** 会被鼠标推开、再弹回原位的点阵网格。静止时自动停帧。 */
export function GridCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const isCoarse = window.matchMedia('(hover: none), (pointer: coarse)').matches
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let nodes: Node[] = []
    let cols = 0
    let rows = 0
    let width = 0
    let height = 0
    let frame = 0
    let idle = false
    let visible = true
    let rebuildTimer: number | null = null
    const pointer = { x: NaN, y: NaN }

    function build() {
      cols = Math.ceil(width / SPACING) + 1
      rows = Math.ceil(height / SPACING) + 1
      const offsetX = (width - (cols - 1) * SPACING) / 2
      const offsetY = (height - (rows - 1) * SPACING) / 2
      nodes = []
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const x = offsetX + SPACING * col
          const y = offsetY + SPACING * row
          nodes.push({ restX: x, restY: y, x, y, vx: 0, vy: 0 })
        }
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas!.clientWidth
      height = canvas!.clientHeight
      canvas!.width = width * dpr
      canvas!.height = height * dpr
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      build()
    }

    function wake() {
      if (idle) {
        idle = false
        frame = requestAnimationFrame(tick)
      }
    }

    function onMouseMove(event: MouseEvent) {
      if (isCoarse) return
      const rect = canvas!.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
      wake()
    }

    let lastFrame = 0
    const frameInterval = 1000 / 30

    function tick(now: number) {
      if (!visible || now - lastFrame < frameInterval) {
        frame = requestAnimationFrame(tick)
        return
      }
      lastFrame = now - ((now - lastFrame) % frameInterval)

      const clientWidth = canvas!.clientWidth
      const clientHeight = canvas!.clientHeight
      if (clientWidth !== width || clientHeight !== height) {
        width = clientWidth
        height = clientHeight
        canvas!.width = width * dpr
        canvas!.height = height * dpr
        ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (rebuildTimer) window.clearTimeout(rebuildTimer)
        rebuildTimer = window.setTimeout(build, 150)
      }
      ctx!.clearRect(0, 0, width, height)

      let maxVelocity = 0
      for (const node of nodes) {
        const dx = node.x - pointer.x
        const dy = node.y - pointer.y
        const dist = Math.hypot(dx, dy)
        if (dist < INFLUENCE && dist > 0.1) {
          const force = (1 - dist / INFLUENCE) * PUSH
          node.vx += ((dx / dist) * force) * 0.1
          node.vy += ((dy / dist) * force) * 0.1
        }
        node.vx += (node.restX - node.x) * SPRING
        node.vy += (node.restY - node.y) * SPRING
        node.vx *= DAMPING
        node.vy *= DAMPING
        node.x += node.vx
        node.y += node.vy
        maxVelocity = Math.max(maxVelocity, Math.abs(node.vx) + Math.abs(node.vy))
      }

      ctx!.strokeStyle = 'rgba(255, 255, 255, 0.08)'
      ctx!.lineWidth = 0.5

      // 横向连线
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols - 1; col += 1) {
          const a = nodes[row * cols + col]
          const b = nodes[row * cols + col + 1]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const len = Math.hypot(dx, dy)
          if (len < MIN_SEG) continue
          ctx!.beginPath()
          ctx!.moveTo(a.x + (GAP * dx) / len, a.y + (GAP * dy) / len)
          ctx!.lineTo(b.x - (GAP * dx) / len, b.y - (GAP * dy) / len)
          ctx!.stroke()
        }
      }

      // 纵向连线
      for (let col = 0; col < cols; col += 1) {
        for (let row = 0; row < rows - 1; row += 1) {
          const a = nodes[row * cols + col]
          const b = nodes[(row + 1) * cols + col]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const len = Math.hypot(dx, dy)
          if (len < MIN_SEG) continue
          ctx!.beginPath()
          ctx!.moveTo(a.x + (GAP * dx) / len, a.y + (GAP * dy) / len)
          ctx!.lineTo(b.x - (GAP * dx) / len, b.y - (GAP * dy) / len)
          ctx!.stroke()
        }
      }

      // 节点：靠近鼠标时变大变亮
      ctx!.fillStyle = 'rgba(255, 255, 255, 0.16)'
      for (const node of nodes) {
        let size = 1.8
        let alpha = 0.16
        if (!Number.isNaN(pointer.x) && !Number.isNaN(pointer.y)) {
          const proximity = Math.max(
            0,
            1 - Math.hypot(node.x - pointer.x, node.y - pointer.y) / INFLUENCE,
          )
          size = 1.8 + 2 * proximity
          alpha += 0.4 * proximity
        }
        ctx!.globalAlpha = alpha
        ctx!.fillRect(node.x - size, node.y - size, 2 * size, 2 * size)
      }
      ctx!.globalAlpha = 1

      // 全场静止就停帧，等下一次鼠标移动再唤醒
      if (maxVelocity < 0.01) {
        idle = true
        return
      }
      frame = requestAnimationFrame(tick)
    }

    resize()
    window.addEventListener('resize', resize)
    if (!isCoarse) window.addEventListener('mousemove', onMouseMove)

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) wake()
    })
    observer.observe(canvas)

    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      if (rebuildTimer) window.clearTimeout(rebuildTimer)
      window.removeEventListener('resize', resize)
      if (!isCoarse) window.removeEventListener('mousemove', onMouseMove)
      observer.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full bg-transparent"
    />
  )
}
