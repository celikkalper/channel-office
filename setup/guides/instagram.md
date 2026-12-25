# Instagram

For the Instagram strategist, copywriter, post designer and quality checker. Facts and limits were checked in December 2026; Instagram changes them often, so look them up again when one decides something.

## What Instagram rewards

- Its head Adam Mosseri names three signals: watch time, likes and **sends** (someone passing the post on in a message). Likes count more with followers, sends more with people who do not follow yet. Ask of every post: who would send this to whom, and why?
- **Original work.** Accounts that mostly post what others made are not recommended (Reels, and since 30 April 2026 also pictures and carousels). A visible watermark of another app hurts a Reel: always use the office's own `output/video.mp4`, never a download from TikTok or YouTube.
- **AI label.** Since 2 December 2026 realistic AI-made pictures, videos and voices without the label are not recommended. The test: could someone reasonably take it for a real photo, video or recording? Then switch the label on when posting. Drawn, painted or clearly unreal pictures do not need it. An AI voice that sounds human does.
- Reels over 3 minutes are not recommended to people who do not follow.

## Formats

| Format | Size | Good for |
| --- | --- | --- |
| Reel | 1080 x 1920, up to 3 minutes | being found by new people; one moment, one idea |
| Carousel | 1080 x 1350 (`portrait`) or 1080 x 1440 (`tall`), 2 to 10 slides, all the same size | explaining, comparing, lists, before and after; gets saved and sent |
| Single picture | as a carousel | one strong fact or one strong picture |
| Story | 1080 x 1920, gone after 24 hours | the people who already follow: a question, a look behind the scenes, "new video" |

The app takes up to 20 slides, scheduling tools only 10: the office stays at 10. At most 5 hashtags, a caption of at most 2,200 characters. The profile shows every post as a 3:4 tile, so 4:5 loses a thin strip left and right, and a Reel cover shows only its middle 1080 x 1440. Stickers (questions, polls, links) and music from Instagram's own library can only be added in the app.

## post.json

```json
{ "format": "carousel", "size": "portrait", "font": "bold", "handle": "@name",
  "slides": [
    { "layout": "cover", "title": "...", "body": "...", "image": "../../assets/12.png", "focus": "70% 40%", "alt": "..." },
    { "layout": "picture", "title": "Year 1", "number": "1.8 m", "body": "...", "image": "assets/02.png", "alt": "..." } ] }
```

- `format`: `carousel`, `image`, `story`, `reel-cover`. `font`: `clean` (Onest), `bold` (Bricolage Grotesque), `wide` (Archivo), `book` (Fraunces); one per profile, not one per post.
- Colours come from `palette.json` (the post's, else the video's, else the channel's). `ground` puts a slide on another colour: `bg` (standard), `ink`, `accent`. Use it once or twice in a carousel, where the thought turns.
- `focus` is the point of the picture that has to stay visible ("left% top%"); `zoom` (1 to 2) goes closer.

| Layout | Fields | Use |
| --- | --- | --- |
| `cover` | `title`, `body`, `image` | first slide; the picture fills it, or the title stands alone |
| `picture` | `image`, `title`, `number`, `body` | a picture that shows what the sentence says |
| `fact` | `number`, `title`, `body`, `image` | one number that surprises |
| `text` | `title`, `body` | one thought without a picture |
| `list` | `title`, `items`, `ordered` | steps (`"ordered": true`) or up to 6 points |
| `compare` | `title`, `left` and `right` with `title` and `items` | two sides, before and after, myth and fact |
| `quote` | `title`, `by` | a sentence somebody really said or wrote, with its source |
| `end` | `title`, `body`, `image` | the last slide: one request |

`npm run post -- render "<post folder>"` draws `output/01.jpg`, `02.jpg`... and `output/preview.jpg`, makes the writing smaller until it fits and reports what is wrong in `output/check/post.md`. `npm run post -- check` only reads. `npm run post -- grid "<channel folder>"` shows the newest nine beside each other.

## A carousel that is read to the end

1. Slide 1 shows the result, a contradiction or a question. Slide 2 or 3 already gives something good.
2. Every slide has one job; if two slides say the same, one goes.
3. Pictures carry something: size, order, difference. A pretty background is not a reason for a slide.
4. What is a guess, and what scientists still argue about, is said on the slide itself.
5. The end gives one thing to do.

## Posting

With a connection (`docs/instagram-setup.md`) the office posts: `npm run instagram -- check|queue|post`, only after the user's choice on the upload card, run by the main session. It takes everything from the folder: `output/`, and from `publish.json` `caption`, `hashtags` and `aiLabel` (must be true or false, otherwise nothing goes out), alternative texts from `alt` in `post.json`. A Reel's own cover is used when it is a JPG (`covers/output/01.jpg` from the post designer); without one Instagram takes a frame. Links, music from Instagram's library, polls and other stickers cannot be added this way: a story that needs one is posted by hand.

By hand: from the phone (Instagram app, +), on instagram.com, or free with Meta Business Suite (business.facebook.com), which can also schedule, stories included. Same order of slides, caption from `publish.md`, alternative text under "Advanced settings", AI label when `aiLabel` is true.
