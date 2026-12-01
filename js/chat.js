(() => {
    'use strict';

    const rules = [
        [/고마워|감사/, ['천만에! 😊', '언제든지!']],
        [/잘 자|잘자|굿나잇|이따 봐|다음에 봐/, ['푹 쉬고 다음에 또 얘기하자!', '응, 나중에 또 봐 👋']],
        [/먹|밥|음식|요리|맛집|치킨|피자/, ['그 얘기 들으니까 배고파진다. 뭐가 제일 맛있었어?', '맛있는 거 좋지! 요즘 자주 먹는 메뉴 있어?']],
        [/운동|러닝|달리|헬스|수영|산책/, ['운동하고 나면 기분이 상쾌하더라. 오늘은 뭐 했어?', '꾸준히 하는 게 제일 어려운 것 같아. 요즘 자주 해?']],
        [/음악|노래|플레이리스트|이어폰|앨범/, ['요즘 반복해서 듣는 노래 있어? 추천해줘 🎧', '난 걷다가 마음에 드는 곡이 나오면 그 길이 더 좋더라. 어떤 음악 좋아해?']],
        [/영화|드라마|넷플릭스/, ['요즘 재밌게 본 작품 있어? 🎬', '나도 볼 거 찾고 있었어. 어떤 장르 좋아해?']],
        [/게임|플레이|스팀/, ['요즘 어떤 게임 해? 🎮', '친구랑 같이 하는 게임이 재밌더라. 넌 혼자 하는 편이야?']],
        [/공부|과제|시험|수업/, ['조금씩 해두면 마음이 편하더라. 오늘은 뭐 하고 있어?', '고생 많아. 중간에 쉬어가면서 해!']],
        [/여행|바다|휴가|공항/, ['가보고 싶은 곳 있어? 난 요즘 바다 보고 싶더라.', '여행은 계획 짤 때부터 설레지. 어디 생각 중이야?']],
        [/날씨|비가|비 와|눈이|더워|추워/, ['날씨에 따라 하루 분위기도 달라지더라. 거기는 어때?', '이런 날엔 집에서 쉬는 것도 좋지. 오늘 뭐 할 거야?']],
        [/^(안녕|하이|반가워|ㅎㅇ|hello\b|hi\b)/i, ['안녕! 오늘 하루 어때? 👋', '반가워! 뭐 하고 있었어?']]
    ];
    const fallback = ['그렇구나. 오늘은 어떤 하루였어?', '우리 음식이나 음악 얘기할까? 요즘 좋아하는 거 있어?', '나랑 영화나 게임 같은 얘기도 해보자!'];
    const maxMessageLength = 500;

    function replyTo(message, previous) {
        const choices = rules.find(([pattern]) => pattern.test(message))?.[1] || fallback;
        const alternatives = choices.filter(reply => reply !== previous);
        return alternatives[Math.floor(Math.random() * alternatives.length)];
    }

    function create({panel, el, image, getFriends, getAccountId, storage}) {
        let routeKey = null;
        let lastHash = null;
        let refreshLog = null;

        function messages(key) {
            try {
                const value = JSON.parse(storage.getItem(key) || '[]');
                return Array.isArray(value) ? value : [];
            } catch {
                return [];
            }
        }

        function list(friends) {
            panel.append(el('h1', '채팅'), el('p', '더미 친구가 주제에 맞춰 자동으로 답장합니다.', 'social-hint'));
            if (!friends.length) {
                const link = el('a', '친구 탭 열기', 'social-button');
                link.href = '#friends';
                panel.append(el('p', '채팅하려면 먼저 더미 친구를 추가해주세요.', 'social-hint'), link);
                return;
            }
            const rows = el('ul', undefined, 'chat-friends');
            for (const friend of friends) {
                const row = el('li');
                const link = el('a', undefined, 'chat-friend');
                link.href = '#chat/' + encodeURIComponent(friend.id);
                const avatar = image(friend, 'chat-avatar');
                avatar.alt = '';
                link.append(avatar, el('strong', friend.name));
                row.append(link);
                rows.append(row);
            }
            panel.append(rows);
        }

        function conversation(friend, accountId, hash) {
            const back = el('a', '← 채팅 목록', 'chat-back');
            back.href = '#chat';
            const avatar = image(friend, 'chat-avatar');
            avatar.alt = '';
            const heading = el('div', undefined, 'chat-heading');
            heading.append(avatar, el('h1', friend.name));
            panel.append(back, heading);

            const log = el('div', undefined, 'chat-log');
            log.setAttribute('role', 'log');
            log.setAttribute('aria-label', friend.name + '님과의 대화');
            log.tabIndex = 0;
            const hint = el('p', '인사, 음식, 운동, 음악 같은 주제로 대화를 시작해보세요.', 'social-hint');
            const status = el('p', '', 'chat-status');
            status.setAttribute('role', 'status');
            const form = el('form', undefined, 'chat-form');
            const input = el('input');
            input.type = 'text';
            input.required = true;
            input.maxLength = maxMessageLength;
            input.placeholder = '메시지를 입력하세요';
            input.setAttribute('aria-label', '메시지');
            const send = el('button', '보내기', 'social-button primary');
            send.type = 'submit';
            form.append(input, send);
            panel.append(log, hint, form, status);

            const key = 'fakebookChat:' + encodeURIComponent(accountId) + ':' + encodeURIComponent(friend.id);
            const bubble = (sender, text) => {
                const node = el('p', undefined, 'chat-bubble chat-bubble-' + sender);
                node.append(el('span', sender === 'user' ? '나: ' : friend.name + ': ', 'chat-sr-only'), document.createTextNode(text));
                return node;
            };
            const appendTurn = turn => log.append(bubble('user', turn.message), bubble('friend', turn.reply));
            const scrollToLatest = () => { log.scrollTop = log.scrollHeight; };
            const renderLog = () => {
                log.replaceChildren();
                for (const turn of messages(key)) {
                    if (typeof turn?.message === 'string' && typeof turn?.reply === 'string') appendTurn(turn);
                }
                scrollToLatest();
            };
            refreshLog = changedKey => { if (changedKey === key || changedKey === null) renderLog(); };
            renderLog();

            form.addEventListener('submit', event => {
                event.preventDefault();
                if (getAccountId() !== accountId || location.hash !== hash || !getFriends().some(person => person.id === friend.id)) return;
                const message = input.value.trim();
                if (!message || message.length > maxMessageLength) return;
                const turns = messages(key);
                const turn = {message, reply: replyTo(message, turns.at(-1)?.reply)};
                try {
                    storage.setItem(key, JSON.stringify([...turns, turn]));
                } catch {
                    status.textContent = '메시지를 저장하지 못했습니다. 브라우저 저장 공간을 확인해주세요.';
                    return;
                }
                appendTurn(turn);
                status.textContent = '';
                input.value = '';
                input.focus();
                scrollToLatest();
            });
        }

        window.addEventListener('storage', event => refreshLog?.(event.key));
        return {
            close() { routeKey = null; lastHash = null; refreshLog = null; },
            render(hash) {
                const accountId = getAccountId();
                const friends = getFriends();
                const friend = friends.find(person => hash === '#chat/' + encodeURIComponent(person.id));
                const visibleIds = hash === '#chat' ? friends.map(person => person.id) : friend?.id;
                const key = JSON.stringify([accountId, hash, visibleIds]);
                if (routeKey === key) return;
                routeKey = key;
                refreshLog = null;
                panel.replaceChildren();
                if (hash !== lastHash) window.scrollTo(0, 0);
                lastHash = hash;
                if (hash === '#chat') {
                    list(friends);
                    return;
                }
                if (friend) conversation(friend, accountId, hash);
                else {
                    panel.append(el('h1', '채팅'), el('p', '친구 목록에 있는 더미 친구와만 채팅할 수 있습니다.', 'social-hint'));
                    const back = el('a', '← 채팅 목록', 'chat-back');
                    back.href = '#chat';
                    panel.append(back);
                }
            }
        };
    }

    window.FakebookChat = {create};
})();
