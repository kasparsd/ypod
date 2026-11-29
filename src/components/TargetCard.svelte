<script>
  import { app, browseChannel, clearTarget, playTarget } from "../state.svelte.js";
  import { clock } from "../lib/url.js";
  import Icon from "./Icon.svelte";

  let play = $state();
  const target = $derived(app.target);
  const queued = $derived(app.queue.length > 0 && !app.finished);
  const isList = $derived(target?.kind !== "video");
  const kind = $derived(
    target?.kind === "video" ? "Video" : target?.kind === "channel" ? "Channel" : "Playlist",
  );
  const meta = $derived(
    target?.kind === "video"
      ? [target.author, target.duration ? clock(target.duration) : ""].filter(Boolean).join(" · ")
      : `${target?.count ?? 0} videos`,
  );

  // Once a link has been read, the next thing to do is Play: keyboard and screen reader users land on it.
  $effect(() => {
    if (target) play?.focus();
  });
</script>

{#if target}
  <section class="card target" aria-label="Loaded link" data-kind={target.kind}>
    <p class="quiet">{kind}</p>
    <h2>{target.title || target.items[0]?.id}</h2>
    {#if meta}<p class="quiet">{meta}</p>{/if}
    {#if target.t}<p class="quiet">Starts at {clock(target.t)}</p>{/if}
    <button type="button" class="primary" data-action="play" bind:this={play} onclick={() => playTarget("now")}>
      {isList ? "Play all" : "Play"}
    </button>
    {#if target.kind === "video" && target.channelId}
      <button type="button" class="more" data-action="more" disabled={app.busy} onclick={() => browseChannel(target.channelId, target.author)}>
        <span>More from {target.author || "this channel"}</span><Icon name="chevron" />
      </button>
    {/if}
    {#if isList}
      <!-- The videos themselves: tap one to start there; the rest follow it in the queue. -->
      <ul class="list rows items" aria-label="Videos in this {kind.toLowerCase()}">
        {#each target.items as item, i (item.id + i)}
          <li>
            <button type="button" class="pick" data-action="pick" onclick={() => playTarget("now", i)}>
              <span class="label"><span class="name">{item.title || item.id}</span></span>
              {#if item.duration}<span class="quiet">{clock(item.duration)}</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <div class="actions">
      {#if queued}
        <button type="button" data-action="next" onclick={() => playTarget("next")}>Play next</button>
        <button type="button" data-action="enqueue" onclick={() => playTarget("end")}>Add to queue</button>
      {/if}
      <button type="button" data-action="dismiss" onclick={clearTarget}>Clear</button>
    </div>
  </section>
{/if}
