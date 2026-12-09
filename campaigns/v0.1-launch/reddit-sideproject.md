# r/SideProject

**Title:** I built a Chrome extension that rewrites a Chinese draft so it reads like a Reddit post, not a translation

I write in Chinese and publish in English. Translation was never the hard part. The hard part was the 40 minutes I spent removing the parts that sound like a press release: the opening, the three-item lists, the "we are excited" energy.

So I built TransCreate Copilot. You paste a draft, pick Reddit, X, or Product Hunt, and it returns three angles in that community's register. It also lists the phrases it removed and why.

What it actually is:

- a rules engine: platform culture, banned-phrase lists, structure, and red flags
- a Chrome MV3 extension that works with no API key (Chrome built-in AI, local Ollama, or a prompt you can paste into any chatbot)
- an open-source repo, MIT, early

What it isn't:

- it won't invent your numbers or your users. If the draft lacks evidence, it leaves a placeholder
- it doesn't guarantee a subreddit will accept the post. r/SideProject and r/programming are different countries; read the pinned rules
- the model output is the least reliable part. The rules are what I trust

I'm the person who built it. No launch metrics and no testimonials, because there aren't any yet.

Try it on a draft you're nervous about. Which sentence still sounds translated? I'll turn the worst ones into rules.
