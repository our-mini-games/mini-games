import { message } from 'ant-design-vue'
import type { Role } from '@/libs/OnlineMatch.js'

type Stage = 'idle' | 'gathering' | 'invite' | 'answer' | 'connecting' | 'connected'

export default function useWebRTC (
  nickname: string,
  onOpen: (role: Role, opponent: string) => void,
  onData: (data: string) => void,
  onLeave: () => void
) {
  const stage = ref<Stage>('idle')
  const code = ref('')
  let peer: RTCPeerConnection | undefined
  let channel: RTCDataChannel | undefined
  let opponent = ''
  let timeout: number

  function close (reason?: string) {
    window.clearTimeout(timeout)
    const previous = peer
    peer = undefined
    channel?.close()
    channel = undefined
    previous?.close()
    code.value = ''
    stage.value = 'idle'
    onLeave()
    if (reason) message.error(reason)
  }

  function readCode (input: string, type: 'offer' | 'answer'): RTCSessionDescriptionInit {
    const data = JSON.parse(atob(input.trim()))
    if (data.type !== type || typeof data.sdp !== 'string' || typeof data.nickname !== 'string') {
      throw new Error('Invalid invitation')
    }
    opponent = decodeURIComponent(data.nickname)
    return { type, sdp: data.sdp }
  }

  async function begin (invite?: string) {
    if (!window.RTCPeerConnection) {
      message.error('此浏览器不支持 WebRTC')
      return
    }
    const role = invite === undefined ? 'host' : 'guest'
    const connection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    })
    peer = connection
    stage.value = 'gathering'

    function bind (dataChannel: RTCDataChannel) {
      if (peer !== connection) return
      channel = dataChannel
      dataChannel.onopen = () => {
        if (peer !== connection) return
        window.clearTimeout(timeout)
        stage.value = 'connected'
        onOpen(role, opponent)
      }
      dataChannel.onmessage = event => {
        if (peer === connection) onData(event.data)
      }
      dataChannel.onclose = () => {
        if (peer === connection) close('对方已离开或连接中断')
      }
    }

    connection.onconnectionstatechange = () => {
      if (peer !== connection) return
      if (connection.connectionState === 'failed') close('直连失败，请更换网络后重新邀请')
      if (connection.connectionState === 'disconnected') {
        window.clearTimeout(timeout)
        timeout = window.setTimeout(() => close('连接中断，请重新邀请'), 10000)
      }
      if (connection.connectionState === 'connected' && stage.value === 'connected') window.clearTimeout(timeout)
    }

    try {
      if (invite === undefined) {
        bind(connection.createDataChannel('chess'))
      } else {
        connection.ondatachannel = event => bind(event.channel)
        await connection.setRemoteDescription(readCode(invite, 'offer'))
      }
      // Manual signaling sends a single description with all gathered candidates.
      await connection.setLocalDescription()
      if (peer !== connection) return
      function publish () {
        if (peer !== connection) return
        window.clearTimeout(timeout)
        connection.onicegatheringstatechange = null
        const { type, sdp } = connection.localDescription!
        code.value = btoa(JSON.stringify({ type, sdp, nickname: encodeURIComponent(nickname) }))
        stage.value = role === 'host' ? 'invite' : 'answer'
      }
      if (connection.iceGatheringState === 'complete') {
        publish()
      } else {
        connection.onicegatheringstatechange = () => {
          if (connection.iceGatheringState === 'complete') publish()
        }
        timeout = window.setTimeout(publish, 6000)
      }
    } catch {
      if (peer === connection) close(invite === undefined ? '无法创建对局' : '邀请信息无效，请复制完整内容')
    }
  }

  async function connect (answer: string) {
    const connection = peer!
    stage.value = 'connecting'
    try {
      await connection.setRemoteDescription(readCode(answer, 'answer'))
      if (peer === connection && channel?.readyState !== 'open') {
        timeout = window.setTimeout(() => close('直连超时，请更换网络后重新邀请'), 30000)
      }
    } catch {
      if (peer !== connection) return
      stage.value = 'invite'
      message.error('回复信息无效，请复制好友的完整回复')
    }
  }

  function send (data: unknown) {
    if (channel?.readyState !== 'open') {
      close('连接已断开')
      return false
    }
    try {
      channel.send(JSON.stringify(data))
      return true
    } catch {
      close('对局信息发送失败，请重新邀请')
      return false
    }
  }

  onBeforeUnmount(() => close())
  return { stage, code, begin, connect, close, send }
}
