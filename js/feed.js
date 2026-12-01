// 게시물 메타데이터는 localStorage, 첨부 파일은 IndexedDB에 저장합니다.
(() => {
    'use strict';
    const homeRoot = document.querySelector('#localPosts');
    if (!homeRoot) return;
    const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
    const current = () => { const actor = read('fakebookCurrentUser', null); return actor && window.FakebookSocial ? {...actor, name: window.FakebookSocial.profile(actor.id, actor.name).name} : actor; };
    if (!current()?.id) { location.href = 'index.html'; return; }
    const message = text => { document.querySelector('#feedMessage').textContent = text; window.FakebookSocial?.notify?.(text); };
    const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const users = read('fakebookUsers', []);
    const owner = item => {
        if (item.authorId) return item.authorId;
        const matches = users.filter(user => user.name === item.author);
        return matches.length === 1 ? matches[0].id : null;
    };
    const getPosts = () => {
        const raw = read('fakebookPosts', []);
        return (Array.isArray(raw) ? raw : []).map(post => ({
            ...post, authorId: owner(post),
            likedBy: Array.isArray(post.likedBy) ? post.likedBy : [],
            legacyLikes: post.legacyLikes ?? (Array.isArray(post.likedBy) ? 0 : Number(post.likes) || 0),
            savedBy: Array.isArray(post.savedBy) ? post.savedBy : [],
            media: Array.isArray(post.media) ? post.media : [],
            comments: Array.isArray(post.comments) ? post.comments : []
        }));
    };
    const save = posts => {
        try { localStorage.setItem('fakebookPosts', JSON.stringify(posts)); return true; }
        catch { message('저장 공간이 부족하거나 저장소를 사용할 수 없습니다. 변경사항을 저장하지 못했습니다.'); return false; }
    };
    const toggle = (list, id) => list.includes(id) ? list.filter(value => value !== id) : [...list, id];
    let dbPromise;
    function database() {
        if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open('fakebookMedia', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('files');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        }).catch(error => { dbPromise = null; throw error; });
        return dbPromise;
    }
    async function filesTransaction(mode, action) {
        const db = await database();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction('files', mode);
            action(transaction.objectStore('files'));
            transaction.oncomplete = resolve;
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
        });
    }
    async function getFile(id) {
        const db = await database();
        return new Promise((resolve, reject) => {
            const request = db.transaction('files').objectStore('files').get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    const allowed = new Set(['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm','video/ogg']);
    function attachmentType(file) {
        const type = file.type.toLowerCase();
        if (allowed.has(type)) return type;
        if ((!type || type === 'application/octet-stream' || type === 'application/mp4') && /\.mp4$/i.test(file.name)) {
            return 'video/mp4';
        }
        return null;
    }
    const MAX_MEDIA_COUNT = 10, MAX_MEDIA_BYTES = 100 * 1024 * 1024;
    function attachmentError(files, retainedCount = 0) {
        if (retainedCount + files.length > MAX_MEDIA_COUNT) return '첨부 파일은 최대 10개까지 선택할 수 있습니다.';
        if (files.some(file => file.size > MAX_MEDIA_BYTES)) return '첨부 파일은 한 개당 100MB 이하여야 합니다.';
        if (files.some(file => !attachmentType(file))) {
            return '지원하지 않는 파일 형식입니다. 동영상은 MP4, WebM, Ogg를 사용해주세요. MOV는 MP4(H.264)로 변환해주세요.';
        }
        return '';
    }
    let selected = [], previewUrls = [], previewCarousel = null;
    const renderedPosts = new Map();
    let renderedRoot = null, renderedActor = null;
    function releaseViews() {
        for (const view of renderedPosts.values()) { view.editor?.dispose(); view.carousel?.dispose(); view.urls.forEach(URL.revokeObjectURL); }
        renderedPosts.clear();
    }
    function syncIcons(view, post, user) {
        for (const binding of view.bindings) {
            const target = binding.resolve(post); if (!target) continue;
            const list = binding.kind === 'heart' ? target.likedBy || [] : target.savedBy || [];
            binding.button.updateIcon((Number(target.legacyLikes) || 0) + list.length, list.includes(user.id));
        }
    }
    // 좋아요·북마크·예약 시각만 바뀌면 기존 카드/입력창/미디어를 유지합니다.
    const contentSignature = post => JSON.stringify(post, (key, value) =>
        ['likedBy', 'savedBy', 'legacyLikes', 'likes', 'ambient', 'ownConversation', 'defensePlan', 'commentLikePlan', 'hasVideo'].includes(key) ? undefined : value);
    const input = document.querySelector('#postMedia');
    function clearPreview() {
        previewCarousel?.dispose(); previewCarousel = null;
        previewUrls.forEach(URL.revokeObjectURL); previewUrls = [];
        document.querySelector('#mediaPreview').replaceChildren();
    }
    function mediaElement(file, type, urls) {
        const element = document.createElement(type.startsWith('video/') ? 'video' : 'img');
        const blob = file.type === type ? file : file.slice(0, file.size, type);
        const url = URL.createObjectURL(blob);
        urls.push(url);
        if (element.tagName === 'VIDEO') { element.controls = true; element.preload = 'metadata'; element.setAttribute('aria-label', file.name || '첨부 동영상'); }
        else { element.alt = file.name || '첨부 사진'; element.loading = 'lazy'; }
        element.src = url;
        return element;
    }
    function loadSampleImage({src, alt}) {
        const image = document.createElement('img');
        image.alt = alt;
        return new Promise((resolve, reject) => {
            image.addEventListener('load', () => resolve(image), {once: true});
            image.addEventListener('error', () => reject(new Error('첨부 사진을 찾을 수 없습니다.')), {once: true});
            image.src = src;
        });
    }
    function recognizeLegacyVideo(postId, mediaId) {
        const posts = read('fakebookPosts', []);
        if (!Array.isArray(posts)) return;
        const post = posts.find(item => item.id === postId);
        if (!post || post.demo || post.hasVideo || !post.media?.some(item => item.id === mediaId)) return;
        post.hasVideo = true;
        // Older attachments acquire the flag when their stored file is opened.
        try { localStorage.setItem('fakebookPosts', JSON.stringify(posts)); } catch { /* Playback still works. */ }
    }
    function preview() {
        clearPreview(); if (!selected.length) return;
        const files=[...selected], name=textElement('p', files[0].name); name.className='attachment-hint';
        previewCarousel=window.FakebookCarousel.create({count:files.length,label:'첨부 미리보기',onChange:index=>{name.textContent=files[index].name;},load:index=> {
            const file = files[index];
            return mediaElement(file, attachmentType(file), previewUrls);
        }});
        const remove=button('현재 첨부 취소',()=> { selected.splice(previewCarousel.currentIndex,1); input.value=''; preview(); });
        document.querySelector('#mediaPreview').append(previewCarousel.element,name,remove);
    }
    input.addEventListener('change', () => {
        const files = [...input.files];
        const error = attachmentError(files);
        selected = error ? [] : files;
        if (error) input.value = '';
        message(error);
        preview();
    });
    function button(text, action, pressed) {
        const element = document.createElement('button'); element.type = 'button'; element.textContent = text;
        if (pressed !== undefined) element.setAttribute('aria-pressed', String(pressed));
        element.addEventListener('click', action); return element;
    }
    function iconButton(kind, count, pressed, action) {
        const element = button('', action, pressed);
        element.className = `icon-button ${kind}-button`;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', kind === 'heart'
            ? 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z'
            : 'M6 3h12v18l-6-4-6 4V3Z');
        svg.append(path); element.append(svg);
        const countNode = kind === 'heart' ? textElement('span', String(count)) : null;
        if (countNode) element.append(countNode);
        element.updateIcon = (nextCount, nextPressed) => {
            const label = kind === 'heart' ? `좋아요 ${nextCount}개${nextPressed ? ', 취소' : ''}` : (nextPressed ? '저장 취소' : '게시물 저장');
            element.setAttribute('aria-label', label); element.title = label;
            element.setAttribute('aria-pressed', String(nextPressed));
            if (countNode && countNode.textContent !== String(nextCount)) countNode.textContent = String(nextCount);
        };
        element.updateIcon(count, pressed);
        return element;
    }
    function commentForm(label, onSubmit) {
        const form = document.createElement('form'); form.className = 'feed-comments';
        const field = document.createElement('input'); field.placeholder = `${label}을 입력하세요.`;
        field.setAttribute('aria-label', `${label} 내용`); field.required = true; field.maxLength = 2000;
        const submit = document.createElement('button'); submit.type = 'submit'; submit.textContent = `${label} 게시`;
        form.append(field, submit);
        form.addEventListener('submit', event => {
            event.preventDefault(); const text = field.value.trim();
            if (text && text.length <= 2000) onSubmit(text);
        });
        return form;
    }
    const newComment = (actor, text) => ({id: uid(), authorId: actor.id, author: actor.name, text, likedBy: [], createdAt: new Date().toISOString()});
    function commentRow(postId, comment, user, parentId = null, bindings = []) {
        const row = document.createElement('div'); row.className = parentId === null ? 'comment-item' : 'comment-item reply-item';
        const find = post => parentId === null ? post.comments : (post.comments.find(item => item.id === parentId)?.replies || []);
        const body = textElement('p', displayText(comment));
        const header = document.createElement('div'); header.className = 'comment-header';
        const author = document.createElement('div'); author.className = 'comment-author';
        const actions = document.createElement('div'); actions.className = 'comment-actions';
        author.append(window.FakebookSocial ? window.FakebookSocial.author(comment.authorId, comment.author) : textElement('strong', comment.author));
        if (comment.updatedAt) author.append(textElement('small', '수정됨'));
        header.append(author, actions);
        row.append(header, body);
        const liked = comment.likedBy || [];
        const likeButton = iconButton('heart', liked.length, liked.includes(user.id), event =>
            changeReaction(postId, 'heart', post => find(post).find(item => item.id === comment.id), event.currentTarget));
        bindings.push({button: likeButton, kind: 'heart', resolve: post => find(post).find(item => item.id === comment.id)});
        actions.append(likeButton);
        if (comment.authorId === user.id) actions.append(button(parentId === null ? '댓글 삭제' : '답글 삭제', () => change(postId, (post, actor) => {
            const list = find(post); const index = list.findIndex(item => item.id === comment.id && item.authorId === actor.id);
            if (index < 0 || !confirm(parentId === null ? '이 댓글과 달린 답글을 모두 삭제할까요?' : '이 답글을 삭제할까요?')) return false;
            list.splice(index, 1);
        })));
        if (comment.authorId === user.id) {
            const label = parentId === null ? '댓글' : '답글';
            const editor = document.createElement('form');
            editor.className = 'feed-comments comment-editor';
            editor.hidden = true;
            const field = document.createElement('input');
            field.setAttribute('aria-label', `${label} 수정 내용`);
            field.required = true;
            field.maxLength = 2000;
            const submit = document.createElement('button');
            submit.type = 'submit';
            submit.textContent = '수정 저장';
            const editButton = button(`${label} 수정`, () => {
                field.value = comment.text;
                editor.hidden = false;
                body.hidden = true;
                editButton.hidden = true;
                field.focus();
            });
            const cancel = button('수정 취소', () => {
                editor.hidden = true;
                body.hidden = false;
                editButton.hidden = false;
                editButton.focus();
            });
            const controls = document.createElement('div'); controls.className = 'comment-edit-actions';
            controls.append(submit, cancel);
            editor.append(field, controls);
            editor.addEventListener('submit', event => {
                event.preventDefault();
                const text = field.value.trim();
                if (!text || text.length > 2000) {
                    message('수정 내용은 공백을 제외하고 1~2,000자로 입력해주세요.');
                    return;
                }
                change(postId, (post, actor) => {
                    const target = find(post).find(item => item.id === comment.id);
                    if (!target || target.authorId !== actor.id) {
                        message('본인이 작성한 댓글과 답글만 수정할 수 있습니다.');
                        return false;
                    }
                    if (target.text !== text) {
                        target.text = text;
                        target.updatedAt = new Date().toISOString();
                    }
                });
            });
            actions.append(editButton);
            row.append(editor);
        }
        if (parentId === null) {
            const replies = document.createElement('div'); replies.className = 'reply-list';
            const form = commentForm('답글', text => change(postId, (post, actor) => {
                const target = post.comments.find(item => item.id === comment.id);
                if (!target) return false;
                if (!Array.isArray(target.replies)) target.replies = [];
                target.replies.push(newComment(actor, text));
            }));
            form.hidden = true;
            const replyButton = button(`답글 달기 (${(comment.replies || []).length})`, () => {
                form.hidden = !form.hidden; replyButton.setAttribute('aria-expanded', String(!form.hidden));
                if (!form.hidden) form.querySelector('input').focus();
            });
            replyButton.setAttribute('aria-expanded', 'false');
            const replyActions = document.createElement('div'); replyActions.className = 'comment-reply-actions';
            replyActions.append(replyButton); row.append(replyActions);
            for (const reply of comment.replies || []) replies.append(commentRow(postId, reply, user, comment.id, bindings));
            row.append(replies, form);
        }
        return row;
    }
    function change(postId, action) {
        const user = current();
        if (!user?.id) { location.href = 'index.html'; return; }
        const posts = getPosts(); const post = posts.find(item => item.id === postId);
        if (!post || action(post, user, posts) === false) return;
        if (save(posts)) render();
    }
    function changeReaction(postId, kind, resolve, control) {
        const user = current();
        if (!user?.id) { location.href = 'index.html'; return; }
        const posts = getPosts(), post = posts.find(item => item.id === postId);
        const target = post && resolve(post);
        if (!target) return;
        const key = kind === 'heart' ? 'likedBy' : 'savedBy';
        target[key] = toggle(Array.isArray(target[key]) ? target[key] : [], user.id);
        if (!save(posts)) return;
        // 반응 처리에는 목록 선택·카드 배치·미디어 갱신을 실행하지 않습니다.
        control.updateIcon((Number(target.legacyLikes) || 0) + target[key].length, target[key].includes(user.id));
        // 저장됨 목록에서 저장을 취소할 때만 실제로 목록이 달라집니다.
        if (kind === 'bookmark' && location.hash === '#saved' && !target[key].includes(user.id)) render();
    }
    function displayText(item) { return (item.text || '') + (item.emojiVersion === 1 && item.emoji ? ` ${item.emoji}` : ''); }
    function textElement(tag, text) { const element = document.createElement(tag); element.textContent = text; return element; }
    const homePageSize = 10;
    const homePager = document.getElementById('homeFeedPager');
    const homeMore = document.getElementById('homeFeedMore');
    const homeEnd = document.getElementById('homeFeedEnd');
    let homeLimit = homePageSize, homeActor = null, hasMore = false;
    const isHome = () => location.hash !== '#saved' && (window.FakebookSocial?.isFeed?.() ?? true);
    const homeObserver = homePager && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) showMoreHomePosts();
        }, {rootMargin: '0px 0px 320px 0px'})
        : null;

    function showMoreHomePosts() {
        if (!isHome() || !hasMore) return;
        homeObserver?.unobserve(homePager);
        homeLimit += homePageSize;
        render();
    }

    function updateHomePager(home, count, more) {
        const previouslyMore = hasMore;
        hasMore = home && more;
        if (!homePager || !homeMore || !homeEnd) return;
        homePager.hidden = !home || !count;
        homeMore.hidden = !hasMore;
        homeEnd.hidden = hasMore;
        if (hasMore) homeObserver?.observe(homePager);
        else if (previouslyMore) homeObserver?.unobserve(homePager);
    }

    homeMore?.addEventListener('click', showMoreHomePosts);

    function createPostEditor(postId, ownerId) {
        const form = document.createElement('form');
        form.className = 'post-edit-form';
        form.hidden = true;
        const field = document.createElement('textarea');
        field.setAttribute('aria-label', '게시물 내용 수정');
        const pickerId = 'edit-media-' + postId;
        const picker = document.createElement('input');
        picker.id = pickerId;
        picker.type = 'file';
        picker.accept = input.accept;
        picker.multiple = true;
        picker.className = 'attachment-input';
        const label = textElement('label', '사진·동영상 추가');
        label.htmlFor = pickerId;
        label.className = 'attachment-button';
        const pickerWrap = document.createElement('div');
        pickerWrap.className = 'attachment-picker';
        pickerWrap.append(picker, label);
        const hint = textElement('p', '최대 10개 · 파일당 100MB');
        hint.className = 'attachment-hint';
        const previewRoot = document.createElement('div');
        previewRoot.className = 'media-grid post-edit-preview';
        const error = textElement('p', '');
        error.setAttribute('role', 'status');
        const saveButton = textElement('button', '수정 저장');
        saveButton.type = 'submit';
        const controls = document.createElement('div');
        controls.className = 'post-edit-actions';
        let body, gallery, baseline, carousel, urls = [], draft = [], saving = false;

        function resetPreview() {
            carousel?.dispose();
            carousel = null;
            urls.forEach(URL.revokeObjectURL);
            urls = [];
            previewRoot.replaceChildren();
        }

        const remove = button('현재 첨부 삭제', () => {
            if (!carousel || saving) return;
            const index = carousel.currentIndex;
            draft.splice(index, 1);
            error.textContent = '';
            showPreview(index);
            if (draft.length) remove.focus();
            else picker.focus();
        });
        function showPreview(index = 0) {
            resetPreview();
            if (!draft.length) return;
            const items = [...draft], previewFiles = urls;
            const name = textElement('p', '');
            name.className = 'attachment-hint';
            const describe = i => { name.textContent = `${i + 1} / ${items.length} · ${items[i].file?.name || '기존 첨부'}`; };
            carousel = window.FakebookCarousel.create({
                count: items.length, label: '수정 첨부 미리보기', onChange: describe,
                load: async i => {
                    const file = items[i].file || await getFile(items[i].id);
                    if (previewFiles !== urls) return null;
                    const type = file && attachmentType(file);
                    if (!type) throw new Error('첨부 파일을 찾을 수 없습니다.');
                    return mediaElement(file, type, previewFiles);
                }
            });
            if (index) carousel.goTo(Math.min(index, items.length - 1));
            previewRoot.append(carousel.element, name, remove);
        }

        function syncVisibility() {
            body.hidden = gallery.hidden = editButton.hidden = !form.hidden;
        }
        function close() {
            form.hidden = true;
            draft = [];
            picker.value = '';
            resetPreview();
            syncVisibility();
        }
        const editButton = button('게시물 수정', () => {
            const post = getPosts().find(item => item.id === postId);
            if (!post || current()?.id !== ownerId || post.authorId !== ownerId) return;
            baseline = post;
            draft = [...post.media];
            field.value = post.text || '';
            error.textContent = '';
            form.hidden = false;
            gallery.querySelectorAll?.('video').forEach(video => video.pause());
            syncVisibility();
            showPreview();
            field.focus();
        });
        const cancel = button('수정 취소', () => {
            if (saving) return;
            close();
            editButton.focus();
        });
        controls.append(saveButton, cancel);
        form.append(field, pickerWrap, hint, previewRoot, error, controls);
        picker.addEventListener('change', () => {
            if (saving || form.hidden) return;
            const files = [...picker.files];
            picker.value = '';
            if (!files.length) return;
            const invalid = attachmentError(files, draft.length);
            error.textContent = invalid;
            if (invalid) return;
            const firstNew = draft.length;
            draft.push(...files.map(file => ({id: uid(), file})));
            showPreview(firstNew);
        });

        const sameMedia = (a, b) => a.length === b.length && a.every((item, i) => item.id === b[i].id);
        function latestTarget() {
            const posts = getPosts();
            const target = posts.find(item => item.id === postId);
            if (!target || target.authorId !== ownerId || current()?.id !== ownerId || form.hidden) {
                throw new Error('작성자만 수정할 수 있습니다.');
            }
            if (target.text !== baseline.text || !sameMedia(target.media, baseline.media)) {
                throw new Error('게시물이 다른 곳에서 변경되었습니다. 수정을 취소한 뒤 다시 열어주세요.');
            }
            return {posts, target};
        }
        const deleteFiles = ids => filesTransaction('readwrite', store => ids.forEach(id => store.delete(id)));
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (saving || form.hidden) return;
            const text = field.value.trim();
            if (!text && !draft.length) {
                error.textContent = '내용 또는 첨부 파일이 있어야 합니다.';
                field.focus();
                return;
            }
            const changedMedia = !sameMedia(draft, baseline.media);
            const added = draft.filter(item => item.file);
            const keptIds = new Set(draft.map(item => item.id));
            const removedIds = baseline.media.filter(item => !keptIds.has(item.id)).map(item => item.id);
            saving = saveButton.disabled = cancel.disabled = picker.disabled = remove.disabled = field.disabled = true;
            let staged = false;
            try {
                let {posts, target} = latestTarget();
                if (!changedMedia && text === (target.text || '')) { close(); return; }
                if (changedMedia) {
                    const files = await Promise.all(draft.map(item => item.file || getFile(item.id)));
                    if (added.length) {
                        await filesTransaction('readwrite', store => added.forEach(item => store.put(item.file, item.id)));
                        staged = true;
                    }
                    ({posts, target} = latestTarget());
                    target.media = draft.map(({file, ...item}) => item);
                    target.hasVideo = files.some(file => file && attachmentType(file)?.startsWith('video/'));
                }
                target.text = text;
                target.updatedAt = new Date().toISOString();
                if (!save(posts)) throw new Error('저장하지 못했습니다. 변경사항을 유지했으니 다시 시도해주세요.');
            } catch (failure) {
                if (staged) await deleteFiles(added.map(item => item.id)).catch(() => {});
                error.textContent = failure?.message || '첨부 파일을 저장하지 못했습니다. 다시 시도해주세요.';
                return;
            } finally {
                saving = saveButton.disabled = cancel.disabled = picker.disabled = remove.disabled = field.disabled = false;
            }
            close();
            message('게시물이 수정되었습니다.');
            render();
            if (removedIds.length) {
                const referenced = new Set(getPosts().flatMap(post => post.media.map(item => item.id)));
                const unreferenced = removedIds.filter(id => !referenced.has(id));
                if (unreferenced.length) deleteFiles(unreferenced).catch(() => message('게시물은 수정되었지만 첨부 파일 정리에 실패했습니다.'));
            }
        });

        return {
            get open() { return !form.hidden; },
            mount(article, controls, nextBody, nextGallery) {
                body = nextBody;
                gallery = nextGallery;
                controls.append(editButton);
                article.append(form);
                syncVisibility();
            },
            dispose: close
        };
    }

    async function render() {
        const user = current(); if (!user?.id) { location.href = 'index.html'; return; }
        if (homeActor !== user.id) {
            homeActor = user.id;
            homeLimit = homePageSize;
        }
        const profileId = window.FakebookSocial?.profileId?.() || null;
        const root = profileId ? document.getElementById('profilePosts') : homeRoot;
        if (!root || (window.FakebookSocial && !window.FakebookSocial.isFeed() && !profileId)) {
            updateHomePager(false, 0, false);
            return;
        }
        if (renderedRoot !== root || renderedActor !== user.id) {
            releaseViews(); root.replaceChildren(); renderedRoot = root; renderedActor = user.id;
        }
        const saved = location.hash === '#saved';
        if (!profileId) {
            document.querySelector('#feedTitle').textContent = saved ? '저장한 게시물' : '홈';
            for (const [id, active] of [['homeLink', !saved], ['savedLink', saved]]) {
                const link = document.getElementById(id); active ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current');
            }
            document.querySelector('.feed-composer').hidden = saved;
        }
        const allPosts = getPosts();
        const home = !profileId && !saved;
        const homeIds = home ? (window.FakebookSocial?.homePostIds?.(allPosts, homeLimit + 1) || []) : [];
        const homeOrder = new Map(homeIds.slice(0, homeLimit).map((id, index) => [id, index]));
        const posts = allPosts.filter(post => profileId ? post.authorId === profileId : saved ? post.savedBy.includes(user.id) : !post.demo || homeOrder.has(post.id))
            .sort((a, b) => {
                if (home) {
                    if (Boolean(a.demo) !== Boolean(b.demo)) return Number(Boolean(a.demo)) - Number(Boolean(b.demo));
                    if (a.demo) return homeOrder.get(a.id) - homeOrder.get(b.id);
                    const ownFirst = Number(b.authorId === user.id) - Number(a.authorId === user.id);
                    if (ownFirst) return ownFirst;
                }
                return new Date(b.createdAt) - new Date(a.createdAt);
            });
        const ordered = [], profileStamp = localStorage.getItem('fakebookProfiles') || '';
        for (const post of posts) {
            const signature = contentSignature(post) + profileStamp;
            const previous = renderedPosts.get(post.id);
            if (previous?.signature === signature) {
                syncIcons(previous, post, user); ordered.push(previous.article); continue;
            }
            const bindings = [];
            const article = document.createElement('article'); article.className = 'feed-post';
            const header = document.createElement('div'); header.className = 'feed-post-header';
            header.append(window.FakebookSocial ? window.FakebookSocial.author(post.authorId, post.author) : textElement('strong', post.author), textElement('span', new Date(post.createdAt).toLocaleString('ko-KR') + (post.updatedAt ? ' · 수정됨' : '')));
            const manageButtons = document.createElement('div'); manageButtons.className = 'post-manage-buttons';
            if (post.authorId === user.id) header.append(manageButtons);
            if (post.authorId === user.id) manageButtons.append(button('게시물 삭제', () => change(post.id, (target, actor, all) => {
                if (target.authorId !== actor.id || !confirm('이 게시물과 댓글을 삭제할까요?')) return false;
                all.splice(all.indexOf(target), 1);
                // 메타데이터 저장 성공 후에만 파일을 정리합니다.
                if (!save(all)) return false;
                filesTransaction('readwrite', store => target.media.forEach(media => store.delete(media.id))).catch(() => message('게시물은 삭제되었지만 첨부 파일 정리에 실패했습니다.'));
                render(); return false;
            })));
            const body = textElement('p', displayText(post));
            article.append(header, body);
            const sampleImages = window.FakebookAmbient?.sampleImages(post) || [];
            const mediaCount = sampleImages.length || post.media.length;
            const mediaKey = JSON.stringify(sampleImages.length ? sampleImages : post.media);
            const keepMedia = previous?.mediaKey === mediaKey;
            if (previous && !keepMedia) { previous.carousel?.dispose(); previous.urls.forEach(URL.revokeObjectURL); }
            const gallery = keepMedia ? previous.gallery : document.createElement('div');
            gallery.className = 'media-grid';
            const editor = post.authorId === user.id
                ? (previous?.editor?.open ? previous.editor : createPostEditor(post.id, user.id))
                : null;
            if (previous?.editor !== editor) previous?.editor?.dispose();
            editor?.mount(article, manageButtons, body, gallery);
            article.append(gallery);
            const actions = document.createElement('div'); actions.className = 'post-actions';
            const heart = iconButton('heart', post.legacyLikes + post.likedBy.length, post.likedBy.includes(user.id), event => changeReaction(post.id, 'heart', target => target, event.currentTarget));
            const bookmark = iconButton('bookmark', 0, post.savedBy.includes(user.id), event => changeReaction(post.id, 'bookmark', target => target, event.currentTarget));
            bindings.push({button: heart, kind: 'heart', resolve: target => target}, {button: bookmark, kind: 'bookmark', resolve: target => target});
            actions.append(heart, bookmark);
            const commentCount = post.comments.reduce((sum, comment) => sum + 1 + (comment.replies || []).length, 0);
            article.append(actions, textElement('h3', `댓글 ${commentCount}`));
            for (const comment of post.comments) article.append(commentRow(post.id, comment, user, null, bindings));
            const form = commentForm('댓글', text => change(post.id, (target, actor) => target.comments.push(newComment(actor, text))));
            article.append(form);
            const view = {article, gallery, mediaKey, signature, bindings, editor, urls: keepMedia ? previous.urls : [], carousel: keepMedia ? previous.carousel : null};
            renderedPosts.set(post.id, view); ordered.push(article);
            if (!keepMedia && mediaCount) {
                view.carousel=window.FakebookCarousel.create({count:mediaCount,load:async index=> {
                    if (sampleImages.length) return loadSampleImage(sampleImages[index]);
                    const mediaId = post.media[index].id;
                    const file = await getFile(mediaId);
                    if (renderedPosts.get(post.id)?.gallery !== gallery) return null;
                    const type = file && attachmentType(file);
                    if (!type) throw new Error('첨부 파일을 찾을 수 없습니다.');
                    if (!post.demo && !post.hasVideo && type.startsWith('video/')) recognizeLegacyVideo(post.id, mediaId);
                    return mediaElement(file, type, view.urls);
                }});
                gallery.append(view.carousel.element);
            }
        }
        const visibleIds = new Set(posts.map(post => post.id));
        for (const [id, view] of renderedPosts) {
            if (!visibleIds.has(id)) { view.editor?.dispose(); view.carousel?.dispose(); view.urls.forEach(URL.revokeObjectURL); renderedPosts.delete(id); }
        }
        // 순서가 같은 카드는 이동하지 않고, 변경된 카드만 교체합니다.
        ordered.forEach((article, index) => {
            if (root.children[index] !== article) root.insertBefore(article, root.children[index] || null);
        });
        for (const node of [...root.children]) if (!ordered.includes(node)) node.remove();
        if (!posts.length) root.append(textElement('p', profileId ? '아직 작성한 게시물이 없습니다.' : saved ? '저장한 게시물이 없습니다.' : '첫 게시물을 작성해보세요.'));
        updateHomePager(home, homeOrder.size, homeIds.length > homeLimit);
    }
    document.querySelector('#postButton').addEventListener('click', async event => {
        const actor = current(); if (!actor?.id) { location.href = 'index.html'; return; }
        const field = document.querySelector('#postText'); const text = field.value.trim();
        if (!text && !selected.length) { message('내용 또는 사진·영상을 추가해주세요.'); return; }
        const submit = event.currentTarget; submit.disabled = true; input.disabled = true;
        const attachments = selected.map(file => ({ id: uid(), file }));
        try {
            if (attachments.length) await filesTransaction('readwrite', store => attachments.forEach(item => store.put(item.file, item.id)));
            if (current()?.id !== actor.id) throw new Error('계정이 변경되었습니다. 다시 로그인해주세요.');
            const posts = getPosts();
            const hasVideo = attachments.some(({file}) => attachmentType(file)?.startsWith('video/'));
            posts.push({ id: uid(), authorId: actor.id, author: actor.name, text, likedBy: [], legacyLikes: 0, savedBy: [], comments: [], media: attachments.map(item => ({id:item.id})), hasVideo, createdAt: new Date().toISOString() });
            if (!save(posts)) throw new Error('게시물을 저장하지 못했습니다. 저장 공간을 확인해주세요.');
            field.value = ''; input.value = ''; selected = []; clearPreview(); message('게시물이 등록되었습니다.'); render();
        } catch (error) {
            if (attachments.length) await filesTransaction('readwrite', store => attachments.forEach(item => store.delete(item.id))).catch(() => {});
            message(error.message || '첨부 파일 저장에 실패했습니다.');
        } finally { submit.disabled = false; input.disabled = false; }
    });
    window.addEventListener('hashchange', render);
    window.addEventListener('fakebook:profile', render);
    window.addEventListener('fakebook:activity', render);
    window.addEventListener('fakebook:social-render', render);
    window.addEventListener('storage', event => { if (['fakebookPosts', 'fakebookCurrentUser', 'fakebookProfiles'].includes(event.key) || event.key === null) render(); });
    window.addEventListener('pagehide', event => { if (!event.persisted) { previewCarousel?.dispose(); previewUrls.forEach(URL.revokeObjectURL); releaseViews(); } });
    render();
})();

















