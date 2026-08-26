'use server'

import { Dub } from "dub";

const dub = new Dub({
  token: process.env.DUB_API_KEY
});

export async function generateDiscussionInviteLink(discussionId: string) {
  const destinationUrl = `${process.env.NEXT_PUBLIC_APP_URL}/discussion/join/${discussionId}`;

  try {
    const response = await dub.links.create({
      url: destinationUrl,
    });
    // Extract the short URL from the response
    return { link: response.shortLink, error: null };
  } catch (error) {
    // Dub's own malware/phishing filter rejects generic *.vercel.app
    // targets outright ("Malicious URL detected", 422) - confirmed directly
    // against their API with the same key, same request shape, only the
    // domain differing (localhost/example.com both succeed). Nothing on
    // our side to fix short of a custom domain, so fall back to the plain,
    // unshortened URL rather than leaving the instructor with no link at
    // all - it's longer, but it works.
    console.log('Dub link shortening failed, falling back to plain URL:', error);
    return { link: destinationUrl, error: null };
  }
}