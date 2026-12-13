// 3am zoomies. Only imported when someone clicks the Loaves mark.
const dialog = document.createElement('dialog');
dialog.className = 'zoomies';
dialog.setAttribute('aria-labelledby', 'zoomies-title');
dialog.innerHTML = `
    <header>
        <h2 id="zoomies-title">3am zoomies</h2>
        <button class="change-cat" hidden>Change cat</button>
        <output aria-label="Jumps cleared"></output>
        <form method="dialog"><button aria-label="Close game">×</button></form>
    </header>
    <div class="chase">
        <canvas width="400" height="224" aria-label="Three cats chasing a wire toy"></canvas>
        <div class="cat-picker" role="group" aria-label="Choose your cat"></div>
    </div>
    <footer><p role="status"></p><button type="button" autofocus></button></footer>`;
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = new URL('../css/loaves.css', import.meta.url);
await new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = reject;
    document.head.append(sheet);
});
document.body.append(dialog);

const canvas = dialog.querySelector('canvas');
const ctx = canvas.getContext('2d');
const action = dialog.querySelector('footer button');
const hint = dialog.querySelector('p');
const score = dialog.querySelector('output');
const picker = dialog.querySelector('.cat-picker');
const change = dialog.querySelector('.change-cat');
const {sin, cos, round, min, max} = Math;
const startX = 136;
const lead = 158;
const spacing = 58;
const furniture = [
    // Left edge, width, surface height from the top.
    [-60, 384, 166], [367, 181, 150], [600, 167, 170], [818, 151, 144],
    [1023, 178, 158], [1260, 145, 137], [1468, 450, 158],
];
// Leave room for both followers to land before the chase ends.
const finish = furniture.at(-1)[0] + 2 * spacing + 116;
let phase, frame, last, time, x, y, vy, landed, grounded, grace, queued, trail, landing;

function state(name, text, label) {
    phase = name;
    picker.hidden = name !== 'ready';
    change.hidden = name !== 'miss' && name !== 'caught';
    hint.textContent = text;
    action.textContent = label;
}

function reset() {
    x = startX;
    y = furniture[0][2];
    vy = landed = queued = landing = 0;
    grounded = true;
    grace = 0.08;
    trail = [];
    scritches = false;
    rub = 0;
    score.value = '0 / ' + (furniture.length - 1);
}

function choose(index) {
    const leader = cats[index];
    order = [index, ...lineup.filter(i => i !== index).reverse()];
    lineup.forEach((cat, slot) => {
        picker.children[slot].setAttribute('aria-pressed', String(cat === index));
    });
    canvas.setAttribute('aria-label', leader.name + ' leads the chase for the wire toy');
    state('ready', 'Pick a cat to chase the wire toy.', 'Start');
}

function step(dt) {
    if (phase !== 'run') return;
    const leader = cats[order[0]];
    // Slow the entire jump for Emma so she keeps the same horizontal range.
    dt *= leader.pace;
    const speed = 112 + landed * 5;
    x = min(finish, x + speed * dt);
    if (queued > 0 && grace > 0 && landed < furniture.length - 1) {
        vy = -leader.jump;
        grace = queued = 0;
    }
    queued -= dt;
    grace -= dt;
    const prevY = y;
    vy += 660 * dt;
    y += vy * dt;
    grounded = false;
    landing = max(0, landing - dt * 6);
    for (const [i, [left, width, top]] of furniture.entries()) {
        if (x < left - leader.reach || x > left + width + leader.reach || prevY > top || y < top) continue;
        if (vy > 90) landing = 1;
        y = top;
        vy = 0;
        grounded = true;
        grace = 0.08;
        if (i !== landed) {
            landed = i;
            score.value = landed + ' / ' + (furniture.length - 1);
        }
    }
    // Followers replay the leader's path at fixed distances, even as the speed changes.
    trail.push({x, y, grounded, landing});
    while (trail.length > 1 && trail[1].x < x - 2 * spacing) trail.shift();
    if (y >= 213) {
        y = 213;
        grounded = true;
        state('miss', 'Meant to do that. Obviously.', 'Try again');
    }
    if (x === finish && grounded) state('caught', leader.win, 'Play again');
}

function press() {
    if (phase === 'run') {
        queued = 0.12;
    } else {
        reset();
        state('run', cats[order[0]].name + ' leads. Tap or press Space to jump.', 'Jump');
        action.focus({preventScroll: true});
    }
}

change.onclick = () => {
    reset();
    choose(order[0]);
    action.focus({preventScroll: true});
};

function pointerPosition(event) {
    return [
        event.offsetX * canvas.width / canvas.clientWidth,
        event.offsetY * canvas.height / canvas.clientHeight,
    ];
}

let scritches = false, rub = 0;
canvas.onpointermove = event => {
    if (phase !== 'ready') return;
    const [px, py] = pointerPosition(event);
    scritches = Math.abs(px - 226) < 22 && Math.abs(py - 145) < 20;
};
canvas.onpointerleave = () => { scritches = false; };
action.onclick = press;
canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    if (phase === 'ready') {
        const [px, py] = pointerPosition(event);
        const slot = Math.floor(px * lineup.length / canvas.width);
        if (py >= 110 && py <= 190 && slot < lineup.length) {
            choose(lineup[slot]);
            return;
        }
    }
    press();
};
dialog.addEventListener('keydown', event => {
    if (phase === 'ready' && ['ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
        const offset = event.code === 'ArrowLeft' ? -1 : 1;
        choose(lineup[(lineup.indexOf(order[0]) + offset + lineup.length) % lineup.length]);
        action.focus({preventScroll: true});
        return;
    }
    if (!['Space', 'ArrowUp'].includes(event.code)) return;
    if (event.target.closest('button') && event.target !== action) return;
    event.preventDefault();
    if (!event.repeat) press();
});
dialog.addEventListener('close', () => {
    if (!dialog.open) cancelAnimationFrame(frame);
});

function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(round(x), round(y), w, h);
}

function star(x, y, c) {
    box(x - 2, y, 5, 1, c);
    box(x, y - 2, 1, 5, c);
}

function room(scroll) {
    const sky = ctx.createLinearGradient(0, 0, 0, 172);
    sky.addColorStop(0, '#101f4c');
    sky.addColorStop(0.65, '#4665a6');
    sky.addColorStop(1, '#d3899b');
    box(0, 0, 400, 224, sky);
    for (let i = 0; i < 78; i++) {
        const sx = (i * 83 + 420 - scroll * .055) % 420;
        const sy = 5 + (i * i * 41 % 104);
        if (i % 13 === 0) star(sx, sy, '#ffdfa5');
        else box(sx, sy, 1, 1, i % 3 ? '#b5ccff' : '#7e9de7');
    }
    // The moon and the skyline move more slowly than the room.
    const moon = round(289 - scroll * .04);
    for (let i = -19; i <= 19; i++) {
        const r = round(Math.sqrt(380 - i*i));
        box(moon - r, 44 + i, r * 2, 1, '#fff1bd');
    }
    for (const [x, y, w] of [[-52, 9, 45], [-31, 5, 13], [5, 14, 52], [21, 11, 18]]) {
        box(moon + x, 44 + y, w, 3, '#92afe1');
    }
    for (let row = 0; row < 2; row++) {
        const shift = scroll * (row ? .22 : .12);
        for (let i = 0; i < 36; i++) {
            const sx = i * 24 - shift;
            const top = 73 + (i * 71 + row * 5) % 44 + row * 23;
            const color = row ? '#233766' : '#3a528b';
            box(sx, top, 25, 130, color);
            if (i % 3 === 1) box(sx + 5, top - 9, 2, 10, color);
            for (let j = 0; j < 18; j++) {
                if ((j * 7 + i) % 5 < 2) box(sx + 4 + j % 3 * 6, top + 6 + Math.floor(j / 3) * 8,
                    3, 4, (i + j) % 4 ? '#6682bc' : '#ffd595');
            }
        }
    }
    for (let sx = 47 - scroll * .49 % 160; sx < 400; sx += 160) {
        box(sx, 0, 7, 166, '#162548');
        box(sx + 7, 0, 2, 166, '#51689b');
    }
    box(0, 77, 400, 4, '#1a2b51');
    box(0, 81, 400, 1, '#7996c2');
    box(0, 162, 400, 62, '#18294a');
    box(0, 162, 400, 3, '#6275a0');
    box(0, 201, 400, 23, '#382e47');
    box(0, 201, 400, 2, '#745165');
    box(0, 214, 400, 1, '#241f3a');
    for (let sx = -scroll * .66 % 360; sx < 400; sx += 360) {
        // Hanging lamp.
        box(sx + 97, 0, 2, 23, '#172543');
        box(sx + 94, 20, 8, 6, '#42324c');
        for (let n = 0; n < 7; n++) box(sx + 91 - n, 24 + n * 2, 14 + n * 2, 2, '#c07559');
        box(sx + 84, 37, 28, 3, '#ffe2a1');
        box(sx + 95, 40, 6, 3, '#fff9d4');
        const glow = ctx.createRadialGradient(sx + 98, 42, 0, sx + 98, 42, 46);
        glow.addColorStop(0, '#ffb95275');
        glow.addColorStop(1, '#ffb95200');
        box(sx + 52, 0, 92, 88, glow);
    }
}

function platform(i, sx, width, top) {
    const books = ['#b36468','#6376b5','#44908d','#e4a35f','#8f617c'];
    box(sx + 6, top + 6, width - 12, 201 - top, '#492d42');
    box(sx + 8, top + 10, width - 16, 188 - top, '#211e38');
    if (i % 2) {
        for (let j = 10; j < width - 32; j += 39) {
            for (let k = 0; k < 4; k++) {
                const h = 15 + ((j + k * 7) % 16);
                box(sx + j + k*7, 196 - h, 6, h, books[(j+k) % 5]);
                box(sx + j + k*7, 200 - h, 6, 2, '#ffd4a4');
            }
        }
    } else {
        for (let j = 10; j < width - 52; j += 55) {
            box(sx + j, top + 11, 52, 184 - top, '#8f5250');
            box(sx + j + 19, top + 16, 14, 3, '#ffbe7e');
        }
    }
    box(sx + 5, 197, width - 10, 5, '#764452');
    box(sx, top, width, 8, '#aa5b4d');
    box(sx, top, width, 3, '#ffba77');
    box(sx, top + 8, width, 2, '#3c253d');
}

// Movement values use canvas pixels and seconds. Reach allows paws to overlap an edge.
const cats = [
    {name: 'Emma', pace: .88, jump: 276, reach: 4,
     win: 'Emma got it. Reilly woke up the house.',
     hip: 11, back: 17, belly: 5, paw: 3, tail: 13, stride: 5, face: [
        'do...........oo',
        'dood........ooo',
        'dsso.oododo.oao',
        'dsssdoododoooso',
        'dddbboddooodobo',
        'ddbbbodboobdobd',
        'bddbbyybooodyyo',
        'obbbgykbooodyko',
        'ddbbbyywwwwbyyw',
        'oobbowwwpppwwww',
        '.bbowwwwwdwwww.',
        '..oowwwwwwwww..',
        '...wwwwwwww....',
    ]},
    {name: 'Jonesy', pace: 1, jump: 309, reach: 4,
     win: 'Jonesy got it. He would like scritches.',
     hip: 13, back: 20, belly: 9, paw: 3, tail: 15, stride: 8, face: [
        'r..............r',
        'rk............kk',
        'rkk..........kpk',
        'rkpk..rrrrr.kkpk',
        'rkppkrnkkkkkkpsk',
        'nkksnkkkkkkkkkkk',
        'nknnkkkkkkkkkkkk',
        'nkkkkkyyykkkkkyy',
        'kkkkkkygkkkkkkyk',
        'kkkkkkkyykkkkkyy',
        '.nkkkkkkkkknnkkk',
        '..nkkkkkkkkkkkn.',
        '....kkkkkkkkkk..',
    ]},
    {name: 'Reilly', pace: 1, jump: 276, reach: 15,
     win: 'Reilly got it. The shelf held.',
     hip: 14, back: 24, belly: 5, paw: 5, tail: 14, stride: 7, face: [
        '...r..............r..',
        '...rk............rk..',
        '...rpk..........rpk..',
        '...rppknrrrrrrrkppk..',
        '...rkppnknnnkkkpskk..',
        '..rnknnkkkkkkkkkknk..',
        '..rnkkkkkkkkkkkkkkkn.',
        'rrnkkkkkkkyyykkkkyyy.',
        '.nkkkkkkkyggykkkyggy.',
        'nnkkkkkkkykkykkkykky.',
        'knkkkkkkkykkykkkykky.',
        '.nkkkkkkkkyyykkkkyyy.',
        'nnkkkkkkkkkkkkknnkkkn',
        '.nnkkkkkkkkkkknkknk..',
        '..nkkkkkkkkkkkkkkkn..',
        '.nnknkkkkkkkkkkkknn..',
        '...nnkkknnkkkkkn..n..',
        '...n..nnn.nnnn.......',
    ]},
];
// Match the cats at the window from left to right. Emma leads by default.
const lineup = [2, 1, 0];
let order = [0, 1, 2];

for (const index of lineup) {
    const button = document.createElement('button');
    button.textContent = cats[index].name;
    button.onclick = () => {
        choose(index);
        action.focus({preventScroll: true});
    };
    picker.append(button);
}

const coat = {
    k: '#090c17', n: '#1c2338', r: '#47547b', p: '#b57b78', s: '#774a47',
    d: '#332331', b: '#745041', o: '#df823d', a: '#ffb562', w: '#fff0d8',
    y: '#f3c454', g: '#fff4bd',
};

// Rotate a complete sprite so the pixels don't get seams between them.
function faceSprite(cat, blink) {
    const face = document.createElement('canvas');
    face.width = cat.face[0].length;
    face.height = cat.face.length;
    const pixels = face.getContext('2d');
    const emma = cat === cats[0], reilly = cat === cats[2];
    cat.face.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            const key = row[x];
            if (key === '.') continue;
            const closed = blink && (key === 'y' || key === 'g');
            pixels.fillStyle = closed ? (emma ? coat.d : coat.k) : coat[key];
            pixels.fillRect(x, y, 1, 1);
        }
    });
    if (blink) {
        pixels.fillStyle = emma ? coat.d : '#8991ac';
        const y = reilly ? 10 : 8;
        for (const x of reilly ? [9, 16] : [5, 12]) {
            pixels.fillRect(x, y, 3, 1);
            pixels.fillRect(x + 1, y - 1, 1, 1);
        }
    }
    return face;
}

const faces = cats.map(cat => ({open: faceSprite(cat, false), closed: faceSprite(cat, true)}));
ctx.imageSmoothingEnabled = false;

// Local coordinates put the paws at y=0. The collision path stays the same for all three.
function cat(cx, cy, onFloor, index, landing = 0) {
    const c = cats[index];
    const emma = index === 0, jonesy = index === 1, reilly = index === 2;
    const run = phase === 'run' && onFloor;
    const period = 6 * c.stride;
    const distance = round(x - startX) + round(period * index * .3);
    const cycle = distance / period;
    const bob = run ? round((jonesy ? 3 : 2) * Math.abs(sin(cycle * Math.PI * 2))) : 0;
    const squash = round(landing * (reilly ? 5 : 2));
    const back = -c.back - bob + squash;
    const belly = -c.belly - bob;
    const fur = emma ? coat.b : coat.k;
    const nuzzle = jonesy && rub > 0;
    const blink = nuzzle || (time + index * .7) % 3 < .1 || phase === 'caught';
    ctx.save();
    ctx.translate(round(cx), round(cy));
    if (phase === 'ready') ctx.scale(2, 2);
    if (onFloor) box(-c.hip - 2, 0, c.hip * 2 + 5, 2, '#592d4580');

    // Plume, whip and ringed tail.
    for (let j = 0; j < c.tail; j++) {
        const rise = j * (onFloor ? .77 : .3) + sin(time * 4 + index + j * .37) * j * .23;
        const thickness = reilly ? 6 + round(3 * sin(j * .25)) : emma ? 4 : 3;
        const color = emma && j % 6 < 3 ? coat.d : fur;
        box(-c.hip - j, back + 4 - rise, 3, thickness, color);
    }

    // Each pair pushes off, tucks and reaches forward with a slight phase offset.
    for (const far of [true, false]) {
        for (const front of [true, false]) {
            // Cover two stride lengths in contact with the floor, then swing forward.
            const delay = (far ? round(period / 4) : 0) + (front ? 0 : period / 2);
            const travel = (distance + delay) % period;
            const swing = max(0, (travel - 2 * c.stride) / (4 * c.stride));
            const offset = swing ? -round(c.stride * cos(Math.PI * swing)) : c.stride - travel;
            const reach = run ? offset : (far ? -2 : 1);
            const lift = run ? Math.ceil(sin(Math.PI * swing) * 4) : 0;
            const root = (front ? 1 : -1) * (c.hip - 3);
            const dx = onFloor ? reach : (front ? 1 : -1) * (far ? 5 : c.stride + 4);
            const dy = onFloor ? -lift : belly + (far ? 4 : 1);
            const leg = far ? (emma ? coat.d : coat.n) : fur;
            const width = c.paw;
            for (let j = 0; j <= 6; j++) {
                box(root + dx*j/6 - 1, belly - 4 + (dy-belly+1)*j/6, width, 3, leg);
            }
            box(root + dx - 1, dy - 3, width + 2, 3, emma ? coat.w : leg);
        }
    }
    const h = belly - back;
    box(-c.hip, back + 3, 2*c.hip + 2, h - 5, fur);
    box(2 - c.hip, back + 1, 2*c.hip - 2, h - 1, fur);
    box(4 - c.hip, back, 2*c.hip - 6, 1, emma ? coat.o : coat.r);
    if (emma) {
        // Dark saddle, orange shoulder and flank patches, cream bib and belly.
        box(-8, back + 1, 15, 4, coat.d);
        box(-4, back, 4, 8, coat.d);
        box(-2, back + 4, 4, 5, coat.o);
        box(-8, back + 2, 3, 4, coat.o);
        box(-10, back + 4, 4, 4, coat.o);
        box(-10, back + 8, 3, 2, coat.d);
        box(4, back, 6, 8, coat.o);
        box(-6, belly - 2, 15, 2, coat.w);
        box(7, back + 4, 5, h - 4, coat.w);
    } else if (reilly) {
        for (const side of [-1, 1]) {
            for (let j = 0; j < 4; j++) {
                box(side * 14 - 2, back + 4 + j*3, 5, 2, fur);
                box(side * (j*3 + 1), belly - 1, 2, 3, fur);
            }
        }
        box(-10, back - 1, 5, 2, coat.n);
        box(-5, back + 1, 3, 1, coat.r);
    }

    const headX = jonesy ? 7 : emma ? 4 : 3;
    const headY = back - (reilly ? 7 : 6) - (onFloor ? 0 : 2);
    if (nuzzle) {
        heart(-8, -32);
        // Pivot under the cheek, keeping the jaw tucked against the shoulder.
        const lift = rub * rub * (3 - 2 * rub);
        ctx.translate(headX + 5 + lift, headY + 10 - lift);
        ctx.rotate(-lift * (.35 + .09 * sin(time * 4)));
        ctx.translate(-5, -10);
    } else {
        ctx.translate(headX, headY);
    }
    ctx.drawImage(blink ? faces[index].closed : faces[index].open, 0, 0);
    ctx.restore();
}

function heart(cx, top) {
    box(cx - 8, top, 6, 3, '#ff7991');
    box(cx + 2, top, 6, 3, '#ff7991');
    box(cx - 8, top + 3, 16, 3, '#ff7991');
    box(cx - 6, top + 6, 12, 3, '#ff7991');
    box(cx - 3, top + 9, 6, 3, '#ff7991');
}

function toy() {
    const caught = phase === 'caught';
    const t = min(1, (finish - x) / 130);
    const ready = phase === 'ready';
    const tx = ready ? 223 + 23 * sin(time * 2) : lead + 20 + t * (82 + 10 * sin(time * 4));
    const ty = ready ? 26 + 6 * cos(time * 4)
        : caught ? 150 : 139 - t * (29 + 22 * sin(time * 6)) + 3 * cos(time * 12);
    ctx.beginPath();
    ctx.moveTo(409, 3);
    const bend = ready ? 7 : ty - 79 + 25 * sin(time * 5);
    ctx.bezierCurveTo(310, 0, tx + 42, bend, tx, ty);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#f6f4d9';
    ctx.stroke();
    // The rolled paper bits fan out at the end of the spring wire.
    for (let i = -1; i <= 1; i++) {
        ctx.save();
        ctx.translate(round(tx), round(ty));
        ctx.rotate(.4 + i * .73 + .38 * sin(time * 7));
        box(-2, 0, 5, 11, '#803d29');
        box(-1, 0, 3, 10, '#ffbd66');
        box(-1, 1, 1, 8, '#ffe6b4');
        ctx.restore();
    }
    if (caught || sin(8 * time) > 0) star(tx - 11, ty, '#ffef99');
    if (caught) heart(tx - 7, ty - 36);
}

function draw() {
    const scroll = x - lead;
    room(scroll);
    if (phase === 'ready') {
        box(0, 180, canvas.width, 21, '#8f5250');
        box(0, 180, canvas.width, 3, '#ffba77');
        box(0, 188, canvas.width, 2, '#3c253d');
        lineup.forEach((index, slot) => cat((slot + .5) * canvas.width / 3, 180, true, index));
        toy();
        return;
    }
    furniture.forEach(([left, width, top], i) => {
        if (left + width >= scroll && left < scroll + 400) platform(i, left - scroll, width, top);
    });
    for (let i = 2; i >= 0; i--) {
        const index = order[i];
        const behind = i * spacing;
        const sample = trail.find(p => p.x >= x - behind);
        if (behind === 0) cat(lead, y, grounded, index, landing);
        else if (x - behind < startX) cat(lead - behind, furniture[0][2], true, index);
        else if (sample) {
            // The other two stop at the edge if the leader misses.
            const [left, width, top] = furniture[landed];
            const stop = phase === 'miss' && sample.x > left + width - 9;
            cat(stop ? left + width - 9 - scroll : lead - behind,
                stop ? top : sample.y, stop || sample.grounded, index, sample.landing);
        }
    }
    toy();
}

function tick(now) {
    const dt = max(0, min((now - last) / 1000, .05));
    time += dt;
    rub = scritches ? min(1, rub + dt / .32) : max(0, rub - dt / .26);
    last = now;
    // Small steps keep landings reliable at low frame rates.
    const count = Math.ceil(dt * 120);
    for (let i = 0; i < count; i++) step(dt / count);
    draw();
    if (!dialog.open) return;
    frame = requestAnimationFrame(tick);
}

export function play() {
    reset();
    choose(order[0]);
    time = 0;
    last = performance.now();
    cancelAnimationFrame(frame);
    dialog.showModal();
    frame = requestAnimationFrame(tick);
}
