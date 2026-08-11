export const CARD_HEIGHTS = {
    // Fills its flex-1 parent instead of a fixed 90% of the viewport - fixed
    // vh heights ignore how much space StudentViewInfoBanner (above this row
    // in DiscussionClient) actually takes, which was clipping the chat
    // input/consent footer off-screen with no way to scroll to it.
    discussion: 'h-full',
    'waiting-room': 'h-[80vh]'
  } as const;