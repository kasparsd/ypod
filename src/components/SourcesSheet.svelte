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
  import Icon from "./Icon.svelte";
  import Sheet from "./Sheet.svelte";

  let { open, onclose } = $props();
  let server = $state("");
  let token = $state("");
  let found = $state(null); // the detected server, when a relay is waiting for its token
  let problem = $state(null);
  let working = $state(false);

  const sources = $derived(sourceList());
  const healthOf = (source) => (source.pool ? app.health[source.id] : source.health);
  const status = (source) => {
    const health = healthOf(source);
    if (!health) return "Not checked";
    return health.ok ? (health.note ? `Answers · ${health.note}` : "Answers") : "Not responding";
  };
  const kind = (source) =>
    source.pool ? "Shared servers found online" : source.type === "relay" ? "Your relay" : "Invidious server";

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

<Sheet {open} title="Settings" {onclose}>
  <h3>Audio source</h3>
  <p class="quiet">
    Where ypod gets its audio. Connect your own relay for something dependable; the free servers are
    shared and often down.
  </p>
  <ul class="list" data-testid="sources">
    {#each sources as source (source.id)}
      <li data-source={source.id} aria-current={source.id === app.selected ? "true" : undefined}>
        <button
          type="button"
          class="pick"
          data-action="select-source"
          aria-pressed={source.id === app.selected}
          onclick={() => selectSource(source.id)}
        >
          {#if source.id === app.selected}<Icon name="check" />{/if}
          <span class="label">
            <span class="name">{source.label}</span>
            <span class="quiet">{kind(source)} · {status(source)}</span>
          </span>
        </button>
        <button type="button" data-action="check-source" onclick={() => checkSource(source.id)}>Check</button>
        {#if !source.pool}
          <button type="button" class="destructive" data-action="remove-source" onclick={() => removeSource(source.id)}>Remove</button>
        {/if}
      </li>
    {/each}
  </ul>

  <form onsubmit={connect} novalidate>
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
      <div class="problem" role="alert">
        <p><strong>{problem.title}</strong> {problem.text}</p>
        {#if problem.steps.length}
          <details>
            <summary>What to do</summary>
            <ul>{#each problem.steps as step (step)}<li>{step}</li>{/each}</ul>
            {#if problem.detail}<p class="quiet">{problem.detail}</p>{/if}
          </details>
        {/if}
      </div>
    {/if}
    <button type="submit" class="primary" data-action="connect" disabled={working || !server.trim()}>
      {working ? "Connecting…" : found?.type === "relay" ? "Connect" : "Add"}
    </button>
  </form>
</Sheet>
