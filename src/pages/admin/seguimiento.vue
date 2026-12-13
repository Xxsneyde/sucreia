<script setup lang="ts">
import OperationsDashboard from '@/features/admin/OperationsDashboard.vue';

definePageMeta({ middleware: 'seguimiento' });
useHead({
  title: 'Seguimiento operativo',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
});
</script>

<template>
  <OperationsDashboard />
</template>
