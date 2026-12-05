"use client"

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { ArrowRight, Loader2, Users } from 'lucide-react'
import { joinOrCreateGroup } from '@/lib/actions/group'
import { getDiscussionById } from '@/lib/actions/discussion'
import { GroupSelectionClientProps } from "@/types"
  
export default function GroupSelectionClient({ discussionId }: GroupSelectionClientProps) {
  const router = useRouter()
  const [groupNumberInput, setGroupNumberInput] = useState('')
  const [isJoining, setIsJoining] = useState(false)

  const handleJoinGroup = async () => {
    if (!groupNumberInput) {
      toast.error("Please enter a group number")
      return
    }

    setIsJoining(true)
    try {
      const { group, error } = await joinOrCreateGroup(
        discussionId,
        parseInt(groupNumberInput)
      )

      if (error) {
        if (error.message === 'Not authenticated') {
          toast.error("You must be signed in to join a group")
          return
        }
        throw error
      }

      if (group) {
        toast.success("Successfully joined the group")

        // Fetch the discussion data to check its status
        const { discussion, error: discError } = await getDiscussionById(discussionId)
        if (discError) {
          toast.error("Failed to fetch discussion data")
          return
        }
        
        // If the discussion is active, redirect directly into the session.
        if (discussion && discussion.status === 'active') {
          router.push(`/discussion/join/${discussionId}/${group.id}`)
        } else {
          // Otherwise, send the user to the waiting room.
          router.push(`/discussion/join/${discussionId}/${group.id}/waiting-room`)
        }
      }
    } catch (error) {
      console.log('Error joining group:', error)
      toast.error("Failed to join group. Please try again.")
    } finally {
      setIsJoining(false)
    }
  }

  return (
    <div className="student-ui flex min-h-[calc(100dvh-64px)] items-center justify-center p-4">
      <div className="student-panel w-full max-w-md p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Users className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Join your group</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            Enter the number of the breakout room you&apos;re in right now.
          </p>
        </div>

        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            handleJoinGroup()
          }}
        >
          <label htmlFor="group-number" className="sr-only">Group number</label>
          <Input
            id="group-number"
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="Group #"
            value={groupNumberInput}
            onChange={(e) => setGroupNumberInput(e.target.value)}
            className="tabular h-16 rounded-xl border-slate-200 bg-slate-50 text-center text-3xl font-semibold tracking-wide text-slate-900 placeholder:text-lg placeholder:font-normal placeholder:text-slate-400 focus-visible:border-indigo-300 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-indigo-100"
            autoFocus
          />
          <Button
            type="submit"
            disabled={!groupNumberInput || isJoining}
            className="h-12 w-full rounded-xl bg-indigo-600 text-base font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500"
          >
            {isJoining ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Joining…
              </>
            ) : (
              <>
                Join group
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  )
}
