<script setup lang="ts">
import SearchPage from '@/features/explore/SearchPage.vue';
// Portada pública (sucreia.site): cualquiera busca y explora sin cuenta. La cuenta se pide al
// comprar, reservar o escribir por WhatsApp (src/lib/auth-prompt.ts). El enlace para registrarse
// es /login.
definePageMeta({ banner: true });
useHead({ title: 'Buscar negocios' });
</script>
<template><SearchPage /></template>
