const assert = require('node:assert/strict');
const {create} = require('../js/ambient.js');

const minute = 60000;
let now = Date.parse('2026-12-01T00:00:00Z');
let forced;
let seed = 17;
const data = new Map();
const storage = {getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)};
const engine = create({
    storage, now: () => now,
    random: () => forced ?? ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
});
engine.boot();

const videoPost = (text, id = 'video') => ({
    id, text, authorId: 'alice', media: [{id: 'asset'}], hasVideo: true,
    createdAt: new Date(now).toISOString(), comments: [], likedBy: [],
    ambient: {nextAt: now, likes: 0, comments: 0},
    ownConversation: {dueAt: now, started: false, completed: false}
});
const pairing = post => engine.conversationOptions(post, true)[0];
const write = post => storage.setItem('fakebookPosts', JSON.stringify([post]));
const read = () => JSON.parse(storage.getItem('fakebookPosts'))[0];

for (const [caption, topic, expected] of [
    ['오늘 첫 러닝', 'running', /러닝|달리기/],
    ['직접 만든 볶음밥', 'cooking', /요리/],
    ['고양이 일상', 'pets', /반려동물/],
    ['기타 연습 영상', 'music', /연주|연습하는 곡/],
    ['게임 플레이', 'games', /게임|플레이/],
    ['', 'general', /영상/],
    ['러닝을 못 뛰었어', 'general', /영상/],
    ['러닝 완주하고 게임 플레이도 했다', 'general', /영상/]
]) {
    const post = videoPost(caption);
    const comments = engine.positiveCandidates(post);
    assert(comments.length >= 3);
    assert(comments.every(text => expected.test(text) && /영상/.test(text)), caption);
    assert.equal(pairing(post).id, 'video:' + topic);
    if (topic === 'general') assert(comments.every(text => !/러닝|요리|여행|게임|연주/.test(text)));
}
assert.equal(engine.positiveCandidates({text: ''}).length, 24);
assert.equal(engine.positiveCandidates({text: '', media: [{id: 'photo'}]}).length, 32);
assert.doesNotMatch(pairing({...videoPost(''), demo: true}).id, /^video:/);

// A due video post gets a matched critical comment and both matched replies.
write(videoPost('직접 만든 볶음밥'));
forced = .999;
engine.tickOwnConversations('alice');
let post = read();
const pair = pairing(post);
const negative = post.comments[0];
assert.equal(negative.text, pair.negative);
assert.equal(negative.defensePlan.target, 2);
now = negative.defensePlan.dueAt;
engine.tickDefenses('alice');
assert.deepEqual(read().comments[0].replies.map(reply => reply.text), [pair.defense, pair.secondaryDefense]);

// Standard automatic reactions on a captionless video use only the video pool.
write(videoPost(''));
forced = .1;
engine.tickPosts('alice');
post = read();
assert.equal(post.comments.length, 2);
assert.equal(new Set(post.comments.map(comment => comment.text)).size, 2);
assert(post.comments.every(comment => engine.positiveCandidates(post).includes(comment.text) && !comment.negative));

console.log('PASS: video captions and safe fallback, unchanged text/photo/demo paths, matched negative/defenses, and generated positive video comments');
