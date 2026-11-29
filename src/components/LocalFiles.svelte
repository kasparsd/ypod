<script>
  import { playFiles } from "../state.svelte.js";
  let picker = $state();
</script>

<div class="local">
  <input
    bind:this={picker}
    type="file"
    accept="audio/*"
    multiple
    hidden
    onchange={(e) => {
      playFiles(e.currentTarget.files);
      e.currentTarget.value = "";
    }}
  />
  <button type="button" class="quiet" data-action="local" onclick={() => picker.click()}>
    Play audio files from this device
  </button>
</div>
