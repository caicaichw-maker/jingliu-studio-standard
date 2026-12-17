import {useUIStore} from '../uiStore'
import {useChatCommandStore} from './chatCommandStore'
export function dispatchCanvasConversation(text:string,canvasNodeId:string):void {
 useUIStore.getState().setAiChatOpen(true)
 useChatCommandStore.getState().dispatchSend({text,canvasNodeId,attachCanvasContext:true})
}
