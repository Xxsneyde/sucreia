<script setup lang="ts">
import { CircleCheck, Info, X } from '@lucide/vue';
import { useToast } from '@/lib/toast';

// Aviso destacado arriba de la pantalla (ver lib/toast).
const toast = useToast();
</script>

<template>
  <div class="tst-wrap" aria-live="polite">
    <Transition name="tst">
      <div
        v-if="toast.current.value"
        :key="toast.current.value.id"
        :class="['tst', `tst--${toast.current.value.tone}`]"
        role="status"
      >
        <span class="tst-icon" aria-hidden="true">
          <CircleCheck v-if="toast.current.value.tone === 'success'" :size="26" />
          <Info v-else :size="26" />
        </span>
        <div class="tst-main">
          <strong>{{ toast.current.value.title }}</strong>
          <p v-if="toast.current.value.text">{{ toast.current.value.text }}</p>
        </div>
        <button type="button" class="tst-close" aria-label="Cerrar aviso" @click="toast.close()">
          <X :size="18" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.tst-wrap {
  z-index: 80;
  pointer-events: none;
  justify-content: center;
  padding: 0 16px;
  display: flex;
  position: fixed;
  top: 18px;
  left: 0;
  right: 0;
}
.tst {
  pointer-events: auto;
  color: #fff;
  border-radius: 18px;
  align-items: center;
  gap: 14px;
  width: min(100%, 520px);
  padding: 16px 18px;
  display: flex;
  box-shadow: 0 18px 40px #0f172a40;
}
.tst--success {
  background: linear-gradient(135deg, #15803d, #166534);
}
.tst--info {
  background: linear-gradient(135deg, #1565c0, #0a2357);
}
.tst-icon {
  background: #ffffff26;
  border-radius: 50%;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  display: grid;
}
.tst-main {
  flex: 1;
  min-width: 0;
}
.tst-main strong {
  font-size: 17px;
  display: block;
}
.tst-main p {
  opacity: 0.92;
  margin: 2px 0 0;
  font-size: 14px;
  line-height: 1.4;
}
.tst-close {
  color: #fff;
  cursor: pointer;
  background: #ffffff1f;
  border: 0;
  border-radius: 10px;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  display: grid;
}
.tst-close:hover {
  background: #ffffff38;
}
.tst-enter-active,
.tst-leave-active {
  transition:
    opacity 0.25s,
    transform 0.25s;
}
.tst-enter-from,
.tst-leave-to {
  opacity: 0;
  transform: translateY(-16px) scale(0.98);
}
@media (prefers-reduced-motion: reduce) {
  .tst-enter-active,
  .tst-leave-active {
    transition: none;
  }
}
</style>
