(() => {
    'use strict';

    const greetings = ['greet-day', 'greet-long-time', 'greet-available', 'greet-activity'];
    const topics = ['food', 'exercise', 'music', 'movie', 'games', 'travel'];
    const switchTopic = 'switch-topic';
    // 저장된 대화를 이어갈 수 있도록 선택지 ID는 문구를 다듬어도 유지합니다.
    // 각 항목은 보낼 메시지, 친구의 답장, 그 답장 뒤에 제시할 선택지입니다.
    const dialogue = {
        'greet-day': ['안녕! 오늘 하루 어때?', '안녕! 오늘은 일이 좀 일찍 끝나서 여유로워. 무슨 얘기 할까?', topics],
        'greet-long-time': ['오랜만이야! 잘 지냈어?', '오랜만이다! 응, 잘 지냈어. 이렇게 얘기하니까 반갑네.', topics],
        'greet-available': ['지금 잠깐 얘기할 수 있어?', '응, 지금 쉬는 중이야. 편하게 얘기해!', topics],
        'greet-activity': ['뭐 하고 있었어?', '방금 차 한 잔 우려뒀어. 마시면서 수다 떨자!', topics],
        food: ['오늘은 무슨 음식을 먹었어?', '점심에 김치볶음밥 먹었어. 계란도 올렸지!', ['food-cook', 'food-spicy']],
        'food-cook': ['직접 만든 거야?', '응! 남은 김치랑 밥을 같이 볶았어. 마지막에 참기름도 조금 넣었어.', ['food-tip']],
        'food-spicy': ['많이 매웠어?', '살짝 매콤했어. 반숙 계란이랑 먹으니까 딱 좋더라.', ['food-mild']],
        'food-tip': ['나도 만들어볼래. 팁 있어?', '김치를 먼저 볶고 밥을 넣어봐. 밥알도 덜 뭉치고 맛있더라.'],
        'food-mild': ['덜 맵게 먹으려면 어떻게 해?', '고추장은 빼고 김치 양을 줄여봐. 계란을 하나 더 올려도 좋고.'],
        exercise: ['오늘은 어떤 운동 했어?', '저녁에 집 근처 공원에서 20분 정도 뛰었어.', ['exercise-pace', 'exercise-route']],
        'exercise-pace': ['어느 정도 속도로 뛰었어?', '옆 사람과 얘기할 수 있을 만큼 천천히. 오랜만이라 무리하지 않았어.', ['exercise-break']],
        'exercise-route': ['공원 코스는 어땠어?', '연못을 한 바퀴 도는 길이야. 저녁엔 조명이 켜져서 분위기가 좋더라.', ['exercise-time']],
        'exercise-break': ['중간에 걷기도 했어?', '응, 숨이 가빠지면 잠깐 걷고 다시 뛰었어. 그렇게 하니 끝까지 가기 편했어.'],
        'exercise-time': ['언제 가면 덜 붐벼?', '내가 간 평일 저녁에는 한산했어. 주말엔 아침이 더 조용할 것 같아.'],
        music: ['요즘 어떤 노래를 자주 들어?', '집에 돌아오는 길에 잔잔한 어쿠스틱 곡을 자주 들어.', ['music-mood', 'music-list']],
        'music-mood': ['어쿠스틱 곡이 좋은 이유가 있어?', '기타 소리가 선명해서 좋아. 하루 종일 바쁘다가 들으면 차분해지더라.', ['music-place']],
        'music-list': ['플레이리스트는 어떻게 골라?', '처음에는 가볍게 시작하고 뒤로 갈수록 차분한 곡을 넣어.', ['music-start']],
        'music-place': ['집에서도 그런 음악을 들어?', '응, 책 읽을 때는 가사가 없는 기타 연주곡을 작게 틀어놔.'],
        'music-start': ['첫 곡은 어떤 게 좋아?', '리듬이 가볍고 기타가 잘 들리는 곡. 첫 곡부터 너무 느리면 졸리더라.'],
        movie: ['최근에 어떤 영화 봤어?', '지난 주말에 오래된 우주 탐사 영화를 다시 봤어.', ['movie-scene', 'movie-theater']],
        'movie-scene': ['어떤 장면이 기억에 남았어?', '창밖으로 지구를 바라보는 장면. 대사가 없어서 더 오래 기억에 남았어.', ['movie-music']],
        'movie-theater': ['영화관에서 봤어?', '집에서 봤어. 불 끄고 간식도 챙겨서 작은 영화관처럼 해놓고 봤지.', ['movie-snack']],
        'movie-music': ['그 장면에 음악은 나왔어?', '잔잔하게 깔렸어. 우주선 안의 작은 소리까지 잘 들려서 좋았어.'],
        'movie-snack': ['무슨 간식을 먹었어?', '버터 팝콘! 다음에는 짭짤한 과자도 좀 준비해보려고.'],
        games: ['요즘 무슨 게임 해?', '친구랑 보물찾기하는 협동 게임을 하고 있어.', ['games-team', 'games-moment']],
        'games-team': ['서로 역할을 나눠서 해?', '응, 나는 단서를 찾고 친구는 지도에 표시해. 중간에 역할을 바꾸기도 해.', ['games-role']],
        'games-moment': ['어떤 순간이 제일 재밌었어?', '둘 다 같은 힌트를 다르게 해석해서 엉뚱한 곳에서 마주쳤을 때가 제일 웃겼어.', ['games-treasure']],
        'games-role': ['어느 역할이 더 재밌어?', '난 단서 찾는 게 좋아. 친구가 지도 보고 길을 안내해주면 같이 모험하는 느낌이거든.'],
        'games-treasure': ['그래서 보물은 찾았어?', '응! 처음 지나쳤던 작은 다리 아래에 있었어. 한 바퀴를 다 돌아서야 알았지.'],
        travel: ['다음에 어디로 여행 가고 싶어?', '기차 타고 바닷가 소도시에 가보고 싶어.', ['travel-food', 'travel-time']],
        'travel-food': ['거기서 뭐 먹고 싶어?', '시장에 들러서 갓 튀긴 어묵이랑 따뜻한 국물을 먹고 싶어.', ['travel-market']],
        'travel-time': ['바닷가에는 언제 갈 거야?', '해 질 무렵! 방파제에 앉아서 하늘 색이 바뀌는 걸 보고 싶어.', ['travel-photo']],
        'travel-market': ['시장에서 또 뭐 하고 싶어?', '가게를 한 바퀴 둘러보고 집에 가져갈 간식도 하나 사려고.'],
        'travel-photo': ['노을 사진도 찍을 거야?', '딱 한 장 찍고 나머지 시간에는 파도 소리 들으면서 눈으로 보고 싶어.'],
        [switchTopic]: ['다른 주제로 이야기하자.', '좋아! 무슨 얘기 할까?', topics]
    };

    function nextChoices(turns) {
        if (!turns.length) return greetings;
        const id = turns.at(-1)?.choiceId;
        if (!Object.hasOwn(dialogue, id)) return topics;
        const followUps = dialogue[id][2] || [];
        return followUps === topics ? topics : [...followUps, switchTopic];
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
            panel.append(el('h1', '채팅'), el('p', '친구를 고르고 준비된 질문으로 대화를 시작해보세요.', 'social-hint'));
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
            const choiceTitle = el('h2', '', 'chat-choice-title');
            choiceTitle.id = 'chat-choices-title';
            choiceTitle.tabIndex = -1;
            const choices = el('div', undefined, 'chat-choices');
            choices.setAttribute('role', 'group');
            choices.setAttribute('aria-labelledby', choiceTitle.id);
            const status = el('p', '', 'chat-status');
            status.setAttribute('role', 'status');
            panel.append(log, choiceTitle, choices, status);

            const key = 'fakebookChat:' + encodeURIComponent(accountId) + ':' + encodeURIComponent(friend.id);
            const bubble = (sender, text) => {
                const node = el('p', undefined, 'chat-bubble chat-bubble-' + sender);
                node.append(el('span', sender === 'user' ? '나: ' : friend.name + ': ', 'chat-sr-only'), document.createTextNode(text));
                return node;
            };
            const appendTurn = turn => log.append(bubble('user', turn.message), bubble('friend', turn.reply));
            const scrollToLatest = () => { log.scrollTop = log.scrollHeight; };
            let displayedTurns = 0;
            const renderChoices = turns => {
                const options = nextChoices(turns);
                if (options === greetings) choiceTitle.textContent = '인사 고르기';
                else if (options === topics) choiceTitle.textContent = '대화 주제 고르기';
                else choiceTitle.textContent = '이어서 보낼 말 고르기';
                choices.replaceChildren();
                for (const id of options) {
                    const label = id === switchTopic ? '다른 주제로 이야기하기' : dialogue[id][0];
                    const button = el('button', label, id === switchTopic ? 'chat-choice chat-choice-switch' : 'chat-choice');
                    button.type = 'button';
                    button.addEventListener('click', () => sendChoice(id));
                    choices.append(button);
                }
            };
            const renderLog = turns => {
                log.replaceChildren();
                for (const turn of turns) {
                    if (typeof turn?.message === 'string' && typeof turn?.reply === 'string') appendTurn(turn);
                }
                displayedTurns = turns.length;
                renderChoices(turns);
                scrollToLatest();
            };
            refreshLog = changedKey => {
                if (changedKey === key || changedKey === null) renderLog(messages(key));
            };
            renderLog(messages(key));

            function sendChoice(id) {
                if (getAccountId() !== accountId || location.hash !== hash || !getFriends().some(person => person.id === friend.id)) return;
                const turns = messages(key);
                if (!nextChoices(turns).includes(id)) {
                    renderLog(turns);
                    choiceTitle.focus({preventScroll: true});
                    return;
                }
                const [message, reply] = dialogue[id];
                const turn = {choiceId: id, message, reply};
                const updated = [...turns, turn];
                try {
                    storage.setItem(key, JSON.stringify(updated));
                } catch {
                    status.textContent = '메시지를 저장하지 못했습니다. 브라우저 저장 공간을 확인해주세요.';
                    return;
                }
                if (displayedTurns !== turns.length) renderLog(updated);
                else {
                    appendTurn(turn);
                    displayedTurns = updated.length;
                    renderChoices(updated);
                    scrollToLatest();
                }
                status.textContent = '';
                choiceTitle.focus({preventScroll: true});
            }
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

