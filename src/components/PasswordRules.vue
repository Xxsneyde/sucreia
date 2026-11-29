<script setup lang="ts">
import { computed } from 'vue';
import { Check, Circle } from '@lucide/vue';
import { passwordRules, passwordStrength } from '@/domain/password';

// Barra de seguridad y lista de requisitos de una contraseña nueva; se actualizan mientras se
// escribe.
const props = defineProps<{ password: string; id?: string }>();
const checks = computed(() =>
  passwordRules.map((r) => ({ id: r.id, label: r.label, ok: r.test(props.password) })),
);
const strength = computed(() => passwordStrength(props.password));
</script>

<template>
  <div :id="id" class="pr">
    <div v-if="password" class="pr-meter">
      <div
        class="pr-track"
        role="meter"
        aria-label="Seguridad de la contraseña"
        aria-valuemin="0"
        aria-valuemax="4"
        :aria-valuenow="strength.score"
        :aria-valuetext="strength.label"
      >
        <i
          v-for="n in 4"
          :key="n"
          :style="n <= strength.bars ? { background: strength.color } : undefined"
        />
      </div>
      <span class="pr-level" :style="{ color: strength.color }"
        >Seguridad: <strong>{{ strength.label }}</strong></span
      >
    </div>
    <ul class="pr-list" aria-label="Requisitos de la contraseña">
      <li v-for="c in checks" :key="c.id" :class="{ ok: c.ok }">
        <Check v-if="c.ok" :size="15" aria-hidden="true" />
        <Circle v-else :size="15" aria-hidden="true" />
        <span>{{ c.label }}</span>
        <span class="sr-only">{{ c.ok ? ': cumplido' : ': falta' }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.pr {
  gap: 8px;
  margin: 6px 0 0;
  display: grid;
}
.pr-meter {
  align-items: center;
  gap: 10px;
  display: flex;
}
.pr-track {
  flex: 1;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  display: grid;
}
.pr-track i {
  background: #e2e8f0;
  border-radius: 99px;
  height: 6px;
  transition: background-color 0.2s;
}
.pr-level {
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
}
.pr-list {
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
}
.pr-list li {
  color: var(--muted);
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 500;
  display: flex;
}
.pr-list li.ok {
  color: var(--green-dark, #15803d);
}
.pr-list li svg {
  flex: none;
}
</style>
