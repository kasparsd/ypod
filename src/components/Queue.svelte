<script>
  import { app, clearUpcoming, playAt, removeFromQueue } from "../state.svelte.js";
  import Icon from "./Icon.svelte";
  let list = $state();

  $effect(() => {
    app.idx;
    list?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  });
</script>

{#if app.queue.length > 1}
  <details class="up">
    <summary>Queue · {app.idx + 1} of {app.queue.length}</summary>
    <ol class="list rows queue" bind:this={list}>
      {#each app.queue as item, i (item.id + i)}
        <li>
          <button
            type="button"
            class="pick"
            data-action="queue-item"
            aria-current={i === app.idx ? "true" : undefined}
            onclick={() => playAt(i)}
          >
            <span class="mark" aria-hidden="true">{#if i === app.idx}<Icon name="play" />{/if}</span>
            <span class="label"><span class="name">{item.title || item.id}</span></span>
          </button>
          {#if i !== app.idx}
            <button
              type="button"
              class="bare"
              data-action="queue-remove"
              aria-label={`Remove ${item.title || item.id} from the queue`}
              onclick={() => removeFromQueue(i)}
            >
              Remove
            </button>
          {/if}
        </li>
      {/each}
    </ol>
    {#if app.idx < app.queue.length - 1}
      <button type="button" data-action="queue-clear" onclick={clearUpcoming}>Clear what's up next</button>
    {/if}
  </details>
{/if}
