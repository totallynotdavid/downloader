export const SAMPLES = {
  reddit: {
    video:
      "https://www.reddit.com/r/interestingasfuck/comments/1drzauu/the_chinese_tianlong3_rocket_accidentally/",
    gallery: "https://www.reddit.com/r/cats/comments/1dsdwbc/_/",
    single_image:
      "https://www.reddit.com/r/unixporn/comments/12ruaq1/xperia_10_iii_w_sailfish_w_arch_my_mobile_office/",
    post_with_thumbnail:
      "https://www.reddit.com/r/neverchangejapan/comments/12spx82/ningen_isu_ringo_no_namida_a_metal_song_about_an/",
  },
  instagram: {
    video_reel: "https://www.instagram.com/reel/DeAL9c0FNDL/",
    carousel: "https://www.instagram.com/p/DeAFAiLjZkk/",
    collab_carousel: "https://www.instagram.com/p/DeCi8E3nBjB/",
    single_image: "https://www.instagram.com/p/DcepzLhTqxC/",
  },
  twitter: {
    video: "https://x.com/_DaveMullins/status/1129038424130899969",
    multi_image: "https://x.com/toofarST/status/1992663043185275367",
  },
  imgur: {
    single_image: "https://i.imgur.com/7q4TxW7.png",
    gallery_single_image: "https://imgur.com/gallery/ouMQkN1",
    gallery_single_video: "https://imgur.com/gallery/mouth-movements-hxXHU13",
    gallery_multi_image:
      "https://imgur.com/gallery/art-gallery-ready-to-heist-free-dnd-ttrpg-maps-dTFUK1E",
  },
  youtube: {
    video: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    video_short: "https://www.youtube.com/shorts/9RrdDM_9Cqk",
  },
  tiktok: {
    video: "https://www.tiktok.com/@stayc_official/video/7136124191849417985",
    carousel: "https://www.tiktok.com/@stvr.gvrl/photo/7431630383940193569",
    share_link: "https://vm.tiktok.com/ZGd4hcRFG",
    expired_link: "https://vm.tiktok.com/TTPdhJDvej",
  },
  pinterest: {
    single_image: "https://es.pinterest.com/pin/805651820858880488/",
    video: "https://es.pinterest.com/pin/805651820863629473/",
  },
  facebook: {
    video: "https://www.facebook.com/1551UNMSM/videos/2126724314377208",
    share_link: "https://www.facebook.com/share/v/Hr3BZV9JjaKPy28P/",
    // The post page embeds 5 of the 10 photos; its media set names the rest.
    carousel: "https://www.facebook.com/1551UNMSM/posts/1582271390604244",
    photo_post: "https://www.facebook.com/1551UNMSM/posts/1582792830552100",
    video_post: "https://www.facebook.com/1551UNMSM/posts/1582601433904573",
    missing_post: "https://www.facebook.com/1551UNMSM/posts/1000000000000001",
  },
};

export type AccountSample = {
  username: string;
  pages: number;
  detail?: boolean;
};

export const ACCOUNTS: Record<string, Record<string, AccountSample>> = {
  instagram: {
    // uni_oficial's grid mixes in posts authored by other accounts.
    collabs: { username: "uni_oficial", pages: 2 },
    images: { username: "gft.unmsm", pages: 1, detail: true },
  },
  facebook: {
    page: { username: "1551UNMSM", pages: 2 },
  },
};
