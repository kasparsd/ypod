<script>
  import { app } from "../state.svelte.js";

  let { onsources } = $props();
</script>

<header class="row">
  <h1>ypod</h1>
  {#if app.busy}<span class="pulse" aria-hidden="true"></span>{/if}
  <button type="button" class="bare" data-action="open-sources" onclick={onsources}>Settings</button>
</header>
