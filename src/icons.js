'use strict';

function icon(name,size=20) {
  if(name==='electric') return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor">
    <g transform="translate(.6 .6) scale(.95) rotate(45 12 12)">
      <path fill-rule="evenodd" d="M10.8 2.3 10-.4q-.2-.7.4-1l2.2-1.1q1.1-.4 1 .8l-.4 4v11.2c2.6.1 3.3-1.5 3.5-2.6.2-.8.9-.6 1 .1.5 3.5-2.6 4.3-1.3 7l.9 1.8c1.8 3.7-1.4 5.4-6.3 5.4S4.1 23.1 5.8 19c.9-2.1 1.4-2.6.6-5.3-.9-3.1-.7-5.2.6-6.4.5-.5 1-.2 1 .5 0 2.3.8 4 2.8 4.2Z
      M9.6 15.3h4.8v1.5H9.6zm-.5 4h5.8v1.5H9.1z"/>
    </g></svg>`;
  const paths={
    piano:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM7 4v16m5-16v16m5-16v16M6 4v9h2V4m3 0v9h2V4m3 0v9h2V4',
    drums:'M2 11c0-4 20-4 20 0s-20 4-20 0Zm0 0v7c0 4 20 4 20 0v-7M3 12l4 8 5-6 5 6 4-8M2 2l8 7M22 1l-9 9',
    moon:'M21 13A9 9 0 1 1 11 3a7.3 7.3 0 0 0 10 10Z',
    sun:'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42',
    copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-1-2-1H5Q3 3 3 5v8q0 2 2 2h.5',
    pen:'M4 16 15.6 4.4a2.83 2.83 0 0 1 4 4L8 20l-5 1Z M14 6l4 4',
    undo:'m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12h-2',
    redo:'m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h2',
    export:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    folder:'M2 17V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v2M4 20a2 2 0 0 1-2-2l2-7h18l-2 7a2 2 0 0 1-2 2Z',
    help:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',
    down:'m6 9 6 6 6-6',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
    volume:'M11 4 6 8H2v8h4l5 4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
    mute:'M11 4 6 8H2v8h4l5 4ZM16 9l6 6m0-6-6 6',
    chords:'M4 3v18m5.33-18v18M14.66 3v18M20 3v18M4 6h16M4 12h16M4 18h16',
    note:'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0m12-2a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0',
    tabs:'M3 5h18M3 10h18M3 15h18M3 20h18M8 3v4m8 6v4M7 18v4',
    plus:'M5 12h14M12 5v14',minus:'M5 12h14',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7h-7zM14 14h7v7h-7z',
    x:'m6 6 12 12M6 18 18 6',
    trash:'M3 6h18M9 6V3h6v3m-10 0 1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14m-9 4v7m4-7v7',
    loop:'M17 2l4 4-4 4m4-4H7a4 4 0 0 0-4 4v2m4 10-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-2',
    metronome:'M11 3h3l6 18H4L11 3Zm1 13 8-12m-4 2 4 3M6 16h12',
    arrowD:'M12 3v18m-6-6 6 6 6-6', arrowU:'M12 21V3m-6 6 6-6 6 6',
    cloud:'M6 18a5 5 0 0 1-1-10 7.5 7.5 0 0 1 14 2 4 4 0 1 1 0 8M9 15l2 2 4-4',
    file:'M14 2H5v20h14V7l-5-5Zm0 0v5h5m-11 5h8m-8 4h6',
    wave:'M2 10v4m4-8v12m4-15v18m4-15v12m4-9v6m4-5v4',
    check:'M5 12l4 4L20 5',
    bolt:'M13 2 4 14h7l-1 8 10-13h-8Z',
    pick:'M12 3C6 3 2 5 2 9c0 5 6 13 10 13S22 14 22 9c0-4-4-6-10-6Z',
    acoustic:'M15.9 6.8 19 3.7l.5-1.6 2.6.1-.1 2.6-1.5.5-3.1 3.1M15.9 6.8l1.5 1.6-5.8 5.7-1.5-1.5Zm-2.2 2C12 6 8 7 7.4 10c-.3 1.2-.8 1.8-2.1 2.1-3.8.8-4.3 5.2-1.3 8s7 2 7.9-1.6c.3-1.3 1-1.7 2.3-2 2.9-.6 3.4-4.2 1.2-6.1M6 15.5 8.5 18',
  };
  const fills={
    bass:'M20 1 23 2l-1 3-3 1-7.5 8.5-2-2L18 4l.5-2ZM9.8 9.6c-2.1 1-2.8-.9-1.6-3.1-2 1.2-1.9 3.8-3.9 5C.4 13.5.7 16 3 19s5.8 4 8.2 1.4c1.7-2 1.4-4.8 5-6.3-2.5 0-3.6.1-4-1.4l-2.8 3-2-2zM5 15l3.8 3.8 1-1L6 14z',
    play:'M6 4.5a1.5 1.5 0 0 1 2.3-1.3l12 7.5a1.5 1.5 0 0 1 0 2.6l-12 7.5A1.5 1.5 0 0 1 6 19.5Z',
    stop:'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2',
    pause:'M5 4h5v16H5zM14 4h5v16h-5z',
    prev:'M5 4h2.5v16H5zM19 5a1 1 0 0 0-1.6-.8l-9 7a1 1 0 0 0 0 1.6l9 7A1 1 0 0 0 19 19Z',
    next:'M19 4h-2.5v16H19zM5 5a1 1 0 0 1 1.6-.8l9 7a1 1 0 0 1 0 1.6l-9 7A1 1 0 0 1 5 19Z',
    grip:'M8 4h2v2H8zm6 0h2v2h-2zM8 11h2v2H8zm6 0h2v2h-2zM8 18h2v2H8zm6 0h2v2h-2z'
  };
  const fill=fills[name];
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="${fill?'none':'currentColor'}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${fill||paths[name]}"/>${name==='chords'?'<path stroke-width="5" d="M9.3 6h.01M14.7 12h.01M4 18h.01"/>':''}</svg>`;
}
