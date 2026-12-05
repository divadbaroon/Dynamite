import React, { useState, useEffect } from "react"

import { Loader2, MessagesSquare, SendHorizontal } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { InfoTooltip } from "@/components/ui/info-tooltip"
import ConsentModal from '@/components/Discussion/consent/ConsentModal'

import AudioInput from '@/components/Discussion/audio/AudioInput'
import { DeepgramContextProvider } from '@/components/Discussion/audio/DeepgramContextProvider'
import { useDeepgram } from '@/components/Discussion/audio/DeepgramContextProvider'

import { useUserConsent } from '@/lib/hooks/userConsent'
import { useChatActions } from '@/lib/hooks/chatActions'

import { ChatWindowProps } from '@/types'

const DeepgramInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setDeepgramKey } = useDeepgram()
  
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_DEEPGRAM_API_KEY
    if (key) {
      setDeepgramKey(key)
    } else {
      console.log('Deepgram API key is not set in environment variables')
    }
  }, [setDeepgramKey])

  return <>{children}</>
}

function ChatWindow({
  groupId,
  discussionId,
  isTimeUp,
  messages,
  loading,
  isChannelReady = true,
  scrollAreaRef,
  user,
  currentPointIndex
}: ChatWindowProps) {
  const [newMessage, setNewMessage] = useState("")
  const [showConsentModal, setShowConsentModal] = useState(false)

  const { 
    userData, 
    hasConsented, 
    isProcessingConsent, 
    handleConsent 
  } = useUserConsent(user)
  
  const { 
    handleSendMessage, 
    shouldGroupMessage 
  } = useChatActions({
    user,
    userData,
    hasConsented,
    discussionId,
    currentPointIndex,
    groupId,
    setNewMessage
  })

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    handleSendMessage(newMessage)
  }

  const handleConsentAndClose = async (consented: boolean) => {
    await handleConsent(consented)
    setShowConsentModal(false)
  }

  if (!user) return null

  const inputDisabled = !hasConsented || isTimeUp || !isChannelReady

  return (
    <section className="student-panel flex h-full w-full flex-col overflow-hidden">
      <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 pb-3 pt-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <MessagesSquare className="h-4 w-4" />
          </span>
          <h2 className="text-base font-semibold text-slate-900">Group Chat</h2>
          <InfoTooltip text="Everything said or typed here (audio and text) is recorded and analyzed for this research study, per the consent you agreed to. Your name is anonymized in any stored data." />
        </div>
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <span className={`h-2 w-2 rounded-full ${isChannelReady ? 'bg-emerald-500' : 'animate-pulse bg-amber-400'}`} />
          {isChannelReady ? 'Connected' : 'Connecting…'}
        </span>
      </div>

      {loading ? (
        <div className="flex flex-grow items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-grow" ref={scrollAreaRef}>
            <ScrollArea className="h-full">
              <div className="px-4 py-4 sm:px-5">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <MessagesSquare className="h-5 w-5" />
                    </span>
                    <p className="text-sm font-medium text-slate-700">No messages yet</p>
                    <p className="max-w-xs text-xs text-slate-500">
                      Turn on your mic and start talking, or type below. Everything your group says shows up here.
                    </p>
                  </div>
                )}
                {messages.map((message, index) => {
                  const prevMessage = index > 0 ? messages[index - 1] : null
                  const nextMessage = index < messages.length - 1 ? messages[index + 1] : null
                  const isGrouped = shouldGroupMessage(message, prevMessage)
                  const isLastInGroup = !nextMessage || !shouldGroupMessage(nextMessage, message)
                  const isCurrentUser = message.user_id === user?.id
                  const avatarTone = toneFor(message.username)

                  return (
                    <div key={message.id} className={isGrouped ? 'mt-1' : 'mt-4 first:mt-0'}>
                      <div className={`flex items-end gap-2 ${isCurrentUser ? 'justify-end' : 'justify-start'}`}>
                        {!isCurrentUser && (
                          <div className={`flex-shrink-0 ${isLastInGroup ? '' : 'invisible'}`}>
                            <Avatar className="h-7 w-7">
                              <AvatarFallback className={`text-[11px] font-semibold ${avatarTone}`}>
                                {message.username?.[0]?.toUpperCase() ?? '?'}
                              </AvatarFallback>
                            </Avatar>
                          </div>
                        )}
                        <div className={`flex max-w-[78%] flex-col ${isCurrentUser ? 'items-end' : 'items-start'}`}>
                          {!isGrouped && (
                            <span className="mb-1 px-1 text-[11px] font-medium text-slate-500">
                              {isCurrentUser ? 'You' : message.username}
                            </span>
                          )}
                          <div
                            className={`inline-block px-3.5 py-2 ${
                              isCurrentUser
                                ? 'bg-indigo-600 text-white'
                                : 'border border-slate-200/80 bg-slate-50 text-slate-800'
                            } ${
                              isCurrentUser
                                ? `rounded-2xl ${isLastInGroup ? 'rounded-br-md' : ''}`
                                : `rounded-2xl ${isLastInGroup ? 'rounded-bl-md' : ''}`
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                              {message.content}
                            </p>
                          </div>
                          {isLastInGroup && (
                            <span className="mt-1 px-1 text-[10px] text-slate-400">
                              {new Date(message.created_at).toLocaleTimeString([], {
                                hour: 'numeric',
                                minute: '2-digit'
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          </div>

          <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/60 p-3 sm:p-4">
            {!hasConsented && (
              <div className="mb-3 flex flex-col items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 sm:flex-row">
                <p className="text-xs text-amber-800">
                  Please review and accept the consent form to join the conversation.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowConsentModal(true)}
                  className="h-8 flex-shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                >
                  Review consent form
                </Button>
              </div>
            )}
            <form
              onSubmit={handleFormSubmit}
              className={`flex w-full items-center gap-1.5 rounded-xl border bg-white p-1.5 shadow-sm transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100 ${
                inputDisabled ? 'border-slate-200 opacity-70' : 'border-slate-200'
              }`}
            >
              {user && discussionId && (
                <DeepgramContextProvider>
                  <DeepgramInitializer>
                    <AudioInput
                      onMessageSubmit={handleSendMessage}
                      userId={user.id}
                      discussionId={discussionId}
                      disabled={inputDisabled}
                      isTimeUp={isTimeUp}
                    />
                  </DeepgramInitializer>
                </DeepgramContextProvider>
              )}
              <Input
                placeholder={
                  isTimeUp
                    ? "Time's up - discussion has ended"
                    : !isChannelReady
                      ? "Connecting…"
                      : "Type a message…"
                }
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                className="h-9 flex-1 border-0 bg-transparent px-2 shadow-none focus-visible:ring-0 disabled:cursor-not-allowed"
                disabled={inputDisabled}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send message"
                disabled={inputDisabled || !newMessage.trim()}
                className="h-9 w-9 flex-shrink-0 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                <SendHorizontal className="h-4 w-4" />
              </Button>
            </form>

            <ConsentModal
              isOpen={showConsentModal}
              onClose={() => setShowConsentModal(false)}
              onConsent={handleConsentAndClose}
              isProcessing={isProcessingConsent}
            />
          </div>
        </>
      )}
    </section>
  )
}

// Stable per-name avatar color so classmates are easy to tell apart.
const AVATAR_TONES = [
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-teal-100 text-teal-700',
  'bg-orange-100 text-orange-700',
  'bg-fuchsia-100 text-fuchsia-700',
]

function toneFor(name: string | null | undefined) {
  const s = name ?? ''
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return AVATAR_TONES[Math.abs(h) % AVATAR_TONES.length]
}

export default ChatWindow