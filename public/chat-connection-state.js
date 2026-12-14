export function channelConnected(channel){
 return !!channel&&channel.status==='connected'&&(channel.provider!=='zalo_personal'||!channel.listenerState||channel.listenerState==='listening');
}
export function conversationConnected(state,conversation){
 if(!Array.isArray(state.connections))return true;
 return channelConnected(state.connections.find(channel=>channel.id===conversation?.connectionId));
}
export const conversationActivityTime=conversation=>Math.max(0,Date.parse(conversation.lastAt)||0);
export const hasConversationActivity=conversation=>conversationActivityTime(conversation)>0||Boolean(conversation.lastMessage?.trim());
export const isUnsyncedDisconnectedChat=(conversation,channel)=>channel?.status==='disconnected'&&
 conversation.kind!=='comment'&&!hasConversationActivity(conversation);

export function filterDisconnectedChats(state,{keepUnsynced=false}={}){
 const channels=new Map((state.connections||[]).map(channel=>[channel.id,channel]));
 state.conversations=state.conversations.filter(c=>{
  const channel=channels.get(c.connectionId);
  return channelConnected(channel)||keepUnsynced&&isUnsyncedDisconnectedChat(c,channel);
 });
 const ids=new Set(state.conversations.map(c=>c.id));
 state.messages=state.messages.filter(m=>ids.has(m.conversationId));
 for(const kind of ['staffHandoffs','chatMentions','chatbotRuns','chat_reminders'])if(Array.isArray(state[kind]))state[kind]=state[kind].filter(row=>ids.has(row.conversationId));
 if(Array.isArray(state.chatbotConversations))state.chatbotConversations=state.chatbotConversations.filter(c=>ids.has(c.id));
 return state;
}
