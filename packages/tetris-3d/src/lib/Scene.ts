import * as THREE from 'three'
import { DEPTH, HEIGHT, landingPiece, pieceCells, SHAPES, WIDTH } from './game.js'
import type { Game } from './game.js'

export default class GameScene {
  private readonly scene = new THREE.Scene()
  private readonly nextScene = new THREE.Scene()
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  private readonly nextRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  private readonly camera = new THREE.OrthographicCamera()
  private readonly nextCamera = new THREE.OrthographicCamera(-3.6, 3.6, 2.3, -2.3, 0.1, 50)
  private readonly geometry = new THREE.BoxGeometry(0.94, 0.94, 0.94)
  private readonly settledMaterial = new THREE.MeshStandardMaterial({ roughness: 0.31, metalness: 0.16 })
  private readonly settled = new THREE.InstancedMesh(this.geometry, this.settledMaterial, WIDTH * DEPTH * HEIGHT)
  private readonly actors: THREE.Mesh[] = []
  private readonly ghosts: THREE.Mesh[] = []
  private readonly ghostEdges: THREE.LineSegments[] = []
  private readonly nextActors: THREE.Mesh[] = []
  private readonly marker: THREE.LineLoop
  private readonly flash: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private readonly observer: ResizeObserver
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly light = new THREE.DirectionalLight(0xffe8ba, 3.1)
  private board: number[] | undefined
  private nextKind = -1
  private locks = 0
  private view = 0
  private angle = Math.PI / 4
  private cameraFrom = this.angle
  private cameraTo = this.angle
  private cameraStarted = 0
  private markerFrom = 0
  private markerTo = 0
  private markerStarted = 0
  private flashStarted = -1000
  private animation = 0

  constructor (private readonly element: HTMLElement, nextElement: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.35
    this.element.append(this.renderer.domElement)
    this.scene.add(new THREE.HemisphereLight(0xfff3e8, 0xb38572, 2.2))
    this.light.position.set(-8, 23, 12)
    this.light.castShadow = true
    this.light.shadow.mapSize.set(1024, 1024)
    Object.assign(this.light.shadow.camera, { left: -12, right: 12, top: 24, bottom: -12 })
    this.light.shadow.bias = -0.0006
    this.scene.add(this.light)
    const fill = new THREE.DirectionalLight(0xffd8df, 1.6)
    fill.position.set(10, 10, -8)
    this.scene.add(fill)

    this.settled.castShadow = true
    this.settled.receiveShadow = true
    this.settled.setColorAt(0, new THREE.Color(0xd98fa1))
    this.settled.count = 0
    this.scene.add(this.settled)
    const activeMaterial = new THREE.MeshStandardMaterial({ color: 0xec6f35, roughness: 0.31, metalness: 0.16 })
    const ghostGeometry = new THREE.BoxGeometry(0.96, 0.96, 0.96)
    const edgeGeometry = new THREE.EdgesGeometry(ghostGeometry)
    const ghostMaterial = new THREE.MeshBasicMaterial({ color: 0xef874b, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false })
    const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x8d452b, depthTest: false, depthWrite: false })
    const nextMaterial = new THREE.MeshStandardMaterial({ color: 0xe8a7b8, roughness: 0.31, metalness: 0.16 })
    for (let i = 0; i < 4; i++) {
      const actor = new THREE.Mesh(this.geometry, activeMaterial)
      actor.castShadow = true
      this.actors.push(actor)
      this.scene.add(actor)
      const ghost = new THREE.Mesh(ghostGeometry, ghostMaterial)
      ghost.renderOrder = 4
      this.ghosts.push(ghost)
      this.scene.add(ghost)
      const edge = new THREE.LineSegments(edgeGeometry, edgeMaterial)
      edge.renderOrder = 5
      this.ghostEdges.push(edge)
      this.scene.add(edge)
      const nextActor = new THREE.Mesh(this.geometry, nextMaterial)
      this.nextActors.push(nextActor)
      this.nextScene.add(nextActor)
    }

    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.2, 6.35), new THREE.MeshStandardMaterial({ color: 0xf4bcb0, roughness: 0.7, metalness: 0.15 }))
    floor.position.y = -0.13
    floor.receiveShadow = true
    this.scene.add(floor)
    const grid = new THREE.GridHelper(6, 6, 0xe0b7a9, 0xb98a7e)
    grid.position.y = 0.005
    this.scene.add(grid)
    const vertices: number[] = []
    for (const x of [-3.08, 3.08]) {
      for (const z of [-3.08, 3.08]) vertices.push(x, 0, z, x, HEIGHT, z)
    }
    for (const y of [0, HEIGHT]) {
      vertices.push(-3.08, y, -3.08, 3.08, y, -3.08)
      vertices.push(-3.08, y, -3.08, -3.08, y, 3.08)
      vertices.push(3.08, y, -3.08, 3.08, y, 3.08)
      vertices.push(-3.08, y, 3.08, 3.08, y, 3.08)
    }
    this.scene.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)),
      new THREE.LineBasicMaterial({ color: 0xa56f68, transparent: true, opacity: 0.35 })
    ))
    this.marker = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-3.13, 0.02, -3.13), new THREE.Vector3(3.13, 0.02, -3.13),
        new THREE.Vector3(3.13, 0.02, 3.13), new THREE.Vector3(-3.13, 0.02, 3.13)
      ]),
      new THREE.LineBasicMaterial({ color: 0xb96648, transparent: true, opacity: 0.4, depthTest: false })
    )
    this.marker.renderOrder = 3
    this.scene.add(this.marker)
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0xf47741, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }))
    this.flash.rotation.x = -Math.PI / 2
    this.flash.visible = false
    this.scene.add(this.flash)
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.1 }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -0.24
    shadow.receiveShadow = true
    this.scene.add(shadow)

    this.nextRenderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.nextRenderer.setSize(172, 110, false)
    this.nextRenderer.toneMapping = THREE.ACESFilmicToneMapping
    this.nextRenderer.toneMappingExposure = 1.3
    nextElement.append(this.nextRenderer.domElement)
    this.nextScene.add(new THREE.HemisphereLight(0xfff3d8, 0xb6817f, 3))
    const nextLight = new THREE.DirectionalLight(0xffffff, 3)
    nextLight.position.set(-2, 6, 8)
    this.nextScene.add(nextLight)
    this.nextCamera.position.set(6, 5, 7)
    this.nextCamera.lookAt(0, 0, 0)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(element)
    this.resize()
  }

  update (game: Game, view: number, layer: number): void {
    const now = performance.now()
    if (game.board !== this.board) {
      this.board = game.board
      const colors = [0xd98fa1, 0xe8adba, 0xc87391, 0xe9bcc2]
      const matrix = new THREE.Matrix4()
      let count = 0
      for (let i = 0; i < game.board.length; i++) {
        if (game.board[i] === 0) continue
        matrix.makeTranslation(i % WIDTH - 2.5, Math.floor(i / (WIDTH * DEPTH)) + 0.5, Math.floor(i / WIDTH) % DEPTH - 2.5)
        this.settled.setMatrixAt(count, matrix)
        this.settled.setColorAt(count, new THREE.Color(colors[(game.board[i] - 1) % colors.length]))
        count++
      }
      this.settled.count = count
      this.settled.instanceMatrix.needsUpdate = true
      this.settled.instanceColor!.needsUpdate = true
      this.settled.computeBoundingSphere()
    }

    const active = game.active === null ? [] : pieceCells(game.active)
    const landing = game.active === null ? [] : pieceCells(landingPiece(game.board, game.active))
    for (let i = 0; i < 4; i++) {
      this.actors[i].visible = active.length > 0
      this.ghosts[i].visible = active.length > 0
      this.ghostEdges[i].visible = active.length > 0
      if (active.length === 0) continue
      this.actors[i].position.set(active[i].x - 2.5, active[i].y + 0.5, active[i].z - 2.5)
      this.ghosts[i].position.set(landing[i].x - 2.5, landing[i].y + 0.5, landing[i].z - 2.5)
      this.ghostEdges[i].position.copy(this.ghosts[i].position)
    }
    if (game.next !== this.nextKind) {
      this.nextKind = game.next
      const cells = SHAPES[game.next].cells
      const center = [0, 1, 2].map(axis => (Math.min(...cells.map(cell => cell[axis])) + Math.max(...cells.map(cell => cell[axis]))) / 2)
      cells.forEach(([x, y, z], i) => this.nextActors[i].position.set(x - center[0], y - center[1], z - center[2]))
      this.nextRenderer.render(this.nextScene, this.nextCamera)
    }
    if (view !== this.view) {
      const delta = (view - this.view + 4) % 4
      this.cameraFrom = this.angle
      this.cameraTo += (delta === 3 ? -1 : delta) * Math.PI / 2
      this.cameraStarted = now
      this.view = view
    }
    if (this.markerTo !== layer - 1) {
      this.markerFrom = this.marker.position.y
      this.markerTo = layer - 1
      this.markerStarted = now
    }
    if (game.locks === 0 && this.locks !== 0) {
      this.flashStarted = -1000
      this.flash.visible = false
    }
    if (game.locks > this.locks) {
      this.flashStarted = now
      this.flash.visible = game.lastCleared.length > 0 && !this.reducedMotion
      this.flash.position.y = (game.lastCleared[0] ?? 0) + 0.06
    }
    this.locks = game.locks
    cancelAnimationFrame(this.animation)
    this.frame(now)
  }

  private resize (): void {
    const { width, height } = this.element.getBoundingClientRect()
    const halfHeight = 12.8
    Object.assign(this.camera, { left: -halfHeight * width / height, right: halfHeight * width / height, top: halfHeight, bottom: -halfHeight, near: 0.1, far: 200 })
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
    this.draw()
  }

  private readonly frame = (now: number): void => {
    const cameraProgress = this.reducedMotion ? 1 : Math.min((now - this.cameraStarted) / 240, 1)
    const markerProgress = this.reducedMotion ? 1 : Math.min((now - this.markerStarted) / 180, 1)
    this.angle = this.cameraFrom + (this.cameraTo - this.cameraFrom) * (1 - Math.pow(1 - cameraProgress, 3))
    this.marker.position.y = this.markerFrom + (this.markerTo - this.markerFrom) * (1 - Math.pow(1 - markerProgress, 3))
    const flashProgress = Math.min((now - this.flashStarted) / 220, 1)
    this.settledMaterial.emissive.setHex(0xe99d6e)
    this.settledMaterial.emissiveIntensity = this.reducedMotion ? 0 : 0.18 * (1 - flashProgress)
    this.flash.material.opacity = 0.45 * (1 - flashProgress)
    if (flashProgress === 1) this.flash.visible = false
    this.draw()
    if (cameraProgress < 1 || markerProgress < 1 || flashProgress < 1) this.animation = requestAnimationFrame(this.frame)
  }

  private draw (): void {
    this.camera.position.set(Math.sin(this.angle) * 32, 24, Math.cos(this.angle) * 32)
    this.camera.lookAt(0, 9.2, 0)
    this.renderer.render(this.scene, this.camera)
  }

  dispose (): void {
    cancelAnimationFrame(this.animation)
    this.observer.disconnect()
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    for (const scene of [this.scene, this.nextScene]) {
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry)
          materials.add(object.material as THREE.Material)
        }
      })
    }
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
    this.light.shadow.map?.dispose()
    this.renderer.dispose()
    this.nextRenderer.dispose()
    this.renderer.domElement.remove()
    this.nextRenderer.domElement.remove()
  }
}
