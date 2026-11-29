<script>
  import {
    addSource,
    app,
    checkSource,
    probeServer,
    removeSource,
    selectSource,
    sourceList,
  } from "../state.svelte.js";
  import { asProblem } from "../lib/problem.js";
  import Sheet from "./Sheet.svelte";

  let { open, onclose } = $props();
  let server = $state("");
  let token = $state("");
  let found = $state(null); // the detected server, when a relay is waiting for its token
  let problem = $state(null);
  let working = $state(false);

  const sources = $derived(sourceList());
  const dot = (source) => {
    const health = source.pool ? app.health[source.id] : source.health;
    return health ? (health.ok ? "ok" : "no") : "unknown";
  };
  const note = (source) => {
    const health = source.pool ? app.health[source.id] : source.health;
    return health?.note ?? "";
  };

  function reset() {
    server = "";
    token = "";
    found = null;
    problem = null;
  }

  async function connect(event) {
    event.preventDefault();
    problem = null;
    working = true;
    try {
      found ??= await probeServer(server);
      if (found.type === "relay" && !token.trim()) return; // the token field appears next
      await addSource(found, token);
      reset();
    } catch (error) {
      problem = asProblem(error);
    } finally {
      working = false;
    }
  }
</script>

<Sheet {open} title="Sources" {onclose}>
  <p class="hint">
    Where ypod gets audio. Your own relay is the dependable choice; public servers are free and often
    down.
  </p>
  <ul class="sources" data-testid="sources">
    {#each sources as source (source.id)}
      <li data-source={source.id} aria-current={source.id === app.selected ? "true" : undefined}>
        <button
          type="button"
          class="pick"
          data-action="select-source"
          aria-pressed={source.id === app.selected}
          onclick={() => selectSource(source.id)}
        >
          <span class="dot {dot(source)}" aria-hidden="true"></span>
          <span class="label">
            <span class="name">{source.label}</span>
            <span class="kind">{source.pool ? "Public pool, with failover" : source.type === "relay" ? "Your relay" : "Invidious server"}</span>
          </span>
        </button>
        {#if note(source)}<span class="hint note">{note(source)}</span>{/if}
        <div class="row">
          <button type="button" class="quiet" data-action="check-source" onclick={() => checkSource(source.id)}>Check</button>
          {#if !source.pool}
            <button type="button" class="quiet" data-action="remove-source" onclick={() => removeSource(source.id)}>Remove</button>
          {/if}
        </div>
      </li>
    {/each}
  </ul>

  <form onsubmit={connect} class="add" novalidate>
    <label for="server">Add a server</label>
    <input
      id="server"
      bind:value={server}
      oninput={() => {
        found = null;
      }}
      type="text"
      inputmode="url"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      placeholder="relay.example.com"
      aria-invalid={problem ? "true" : undefined}
    />
    {#if found?.type === "relay"}
      <label for="token">Access token for {new URL(found.origin).host}</label>
      <input id="token" bind:value={token} type="password" autocomplete="off" autocapitalize="off" spellcheck="false" />
    {/if}
    {#if problem}
      <div class="error" role="alert">
        <p><strong>{problem.title}</strong> {problem.text}</p>
        {#if problem.steps.length}
          <details>
            <summary>What to do</summary>
            <ul>{#each problem.steps as step (step)}<li>{step}</li>{/each}</ul>
            {#if problem.detail}<p class="detail">{problem.detail}</p>{/if}
          </details>
        {/if}
      </div>
    {/if}
    <button type="submit" class="primary wide" data-action="connect" disabled={working || !server.trim()}>
      {working ? "Connecting…" : found?.type === "relay" ? "Connect" : "Add"}
    </button>
  </form>
</Sheet>
