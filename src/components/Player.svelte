<script>
  import { clock } from "../lib/url.js";
  import {
    app,
    RATES,
    next,
    previous,
    seek,
    setRate,
    skip,
    togglePlay,
  } from "../state.svelte.js";
  import Icon from "./Icon.svelte";

  let dragging = $state(false);
  let dragValue = $state(0);
  const busy = $derived(app.loading || app.buffering);
  const shown = $derived(dragging ? dragValue : app.elapsed);
  const spoken = $derived(`${clock(shown)}${app.duration > 0 ? ` of ${clock(app.duration)}` : ""}`);
</script>

{#if app.queue.length}
  <section class="dock" aria-label="Player" data-playing={app.playing}>
    <div class="inner">
      <div class="title">{app.title}</div>
      <div class="author quiet">{app.author}</div>
      <div class="scrub">
        <span>{clock(shown)}</span>
        <input
          type="range"
          min="0"
          max={Math.max(1, Math.floor(app.duration))}
          step="1"
          value={Math.floor(shown)}
          aria-label="Seek"
          aria-valuetext={spoken}
          oninput={(e) => {
            dragging = true;
            dragValue = Number(e.currentTarget.value);
          }}
          onchange={(e) => {
            seek(Number(e.currentTarget.value));
            dragging = false;
          }}
        />
        <span>{app.duration > 0 ? `−${clock(app.duration - shown)}` : ""}</span>
      </div>
      <div class="controls">
        <button type="button" class="bare" aria-label="Previous" data-action="previous" onclick={previous}><Icon name="prev" /></button>
        <button type="button" class="bare" aria-label="−15 seconds" data-action="back" onclick={() => skip(-15)}><span class="txt">−15</span></button>
        <button
          type="button"
          class="primary toggle"
          data-action="toggle"
          aria-label={busy ? "Loading" : app.playing ? "Pause" : "Play"}
          onclick={togglePlay}
        >
          {#if busy}<span class="spin" aria-hidden="true"></span>{:else}<Icon name={app.playing ? "pause" : "play"} />{/if}
        </button>
        <button type="button" class="bare" aria-label="+30 seconds" data-action="forward" onclick={() => skip(30)}><span class="txt">+30</span></button>
        <button type="button" class="bare" aria-label="Next" data-action="advance" onclick={next}><Icon name="next" /></button>
        <select
          class="rate"
          data-action="rate"
          aria-label="Playback speed"
          value={app.rate}
          onchange={(e) => setRate(Number(e.currentTarget.value))}
        >
          {#each RATES as rate (rate)}
            <option value={rate}>{rate}×</option>
          {/each}
        </select>
      </div>
    </div>
  </section>
{/if}
