import { ChessAI, type SearchRequest } from './AI.js'

self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  const ai = new ChessAI(data.difficulty, data.currentCamp)
  self.postMessage(ai.getBestMove(data))
}
