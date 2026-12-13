<script setup lang="ts">
import { ArrowDown, Play } from '@lucide/vue';
import { shallowRef } from 'vue';
import SxModal from '@/components/sucre/SxModal.vue';

interface Resource {
  file: string;
  title: string;
  description: string;
  duration: string;
}

const introduction: Resource = {
  file: 'presentacion',
  title: 'Conoce SucreIA',
  description:
    'Descubre cómo SucreIA conecta a quienes quieren comprar local con los emprendimientos de Sucre.',
  duration: '0:30',
};

const tutorials: Resource[] = [
  {
    file: 'registro',
    title: 'Cómo registrarte',
    description: 'Crea tu cuenta para comprar o para registrar tu emprendimiento.',
    duration: '0:50',
  },
  {
    file: 'buscar-negocios',
    title: 'Cómo buscar negocios',
    description: 'Encuentra emprendimientos, productos y servicios en Sucre.',
    duration: '0:51',
  },
  {
    file: 'comprar',
    title: 'Cómo comprar',
    description: 'Elige un producto y aprende a hacer tu pedido.',
    duration: '0:58',
  },
  {
    file: 'vender',
    title: 'Cómo vender',
    description: 'Registra tu negocio y ofrece tus productos o servicios en SucreIA.',
    duration: '1:08',
  },
];

const selected = shallowRef<Resource | null>(null);
const poster = (resource: Resource) => `/recursos/${resource.file}.webp`;
const video = (resource: Resource) => `/recursos/${resource.file}.mp4`;
</script>

<template>
  <div class="resources">
    <header class="resources-intro">
      <h1>Recursos de apoyo</h1>
      <p>Aprende a usar SucreIA con videos cortos y tutoriales paso a paso.</p>
    </header>

    <section class="resources-feature" aria-labelledby="resources-feature-title">
      <div class="resources-feature-copy">
        <p class="resources-kicker">Video de presentación</p>
        <h2 id="resources-feature-title">{{ introduction.title }}</h2>
        <p>{{ introduction.description }}</p>
        <div class="resources-feature-actions">
          <button
            type="button"
            class="resources-play resources-play-feature"
            aria-haspopup="dialog"
            @click="selected = introduction"
          >
            <Play :size="17" aria-hidden="true" />
            Ver presentación
            <span class="resources-feature-time">{{ introduction.duration }}</span>
          </button>
          <a href="#tutoriales" class="resources-jump">
            Ir a los tutoriales <ArrowDown :size="16" aria-hidden="true" />
          </a>
        </div>
      </div>
      <img
        class="resources-feature-poster"
        :src="poster(introduction)"
        width="180"
        height="320"
        alt=""
      />
    </section>

    <section
      id="tutoriales"
      class="resources-tutorials"
      aria-labelledby="resources-tutorials-title"
    >
      <h2 id="resources-tutorials-title">Tutoriales paso a paso</h2>
      <ol class="resources-grid">
        <li v-for="tutorial in tutorials" :key="tutorial.file" class="resources-card">
          <img :src="poster(tutorial)" width="108" height="192" alt="" loading="lazy" />
          <div class="resources-card-copy">
            <h3>{{ tutorial.title }}</h3>
            <p>{{ tutorial.description }}</p>
            <div class="resources-card-actions">
              <button
                type="button"
                class="resources-play resources-play-tutorial"
                :aria-label="`Ver tutorial: ${tutorial.title}`"
                aria-haspopup="dialog"
                @click="selected = tutorial"
              >
                <Play :size="15" aria-hidden="true" />
                Ver tutorial
              </button>
              <span class="resources-duration">{{ tutorial.duration }}</span>
            </div>
          </div>
        </li>
      </ol>
    </section>

    <SxModal v-if="selected" :title="selected.title" @close="selected = null">
      <video
        class="resources-video"
        controls
        autoplay
        playsinline
        :aria-label="selected.title"
        :poster="poster(selected)"
      >
        <source :src="video(selected)" type="video/mp4" />
        <a :href="video(selected)">Abrir el video en formato MP4</a>
      </video>
    </SxModal>
  </div>
</template>

<style scoped>
.resources {
  max-width: 1120px;
  margin-inline: auto;
  padding-block: clamp(16px, 3vw, 36px);
}
.resources-intro {
  margin-bottom: 22px;
}
.resources-intro h1 {
  font-size: clamp(26px, 4vw, 38px);
}
.resources-intro p {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: clamp(14px, 1.6vw, 16px);
}
.resources-feature {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: clamp(20px, 5vw, 72px);
  padding: clamp(24px, 4.8vw, 60px);
  border-radius: 24px;
  background:
    radial-gradient(ellipse at 90% 20%, #2359a7 0%, transparent 55%),
    linear-gradient(125deg, var(--navy-950), var(--navy-800));
  color: #e3edff;
  box-shadow: var(--shadow);
}
.resources-feature-copy > p:not(.resources-kicker) {
  max-width: 43ch;
  margin: 14px 0 20px;
  font-size: clamp(14px, 1.7vw, 17px);
}
.resources-kicker {
  margin-bottom: 10px;
  color: #b7f1c9;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.resources-feature h2 {
  color: #fff;
  font-size: clamp(30px, 5vw, 54px);
}
.resources-feature-poster {
  display: block;
  width: clamp(142px, 20vw, 220px);
  height: auto;
  margin-inline: auto;
  border: 4px solid #fff3;
  border-radius: 19px;
  background: var(--navy-950);
  box-shadow: 0 15px 40px #06142b73;
}
.resources-feature-actions,
.resources-card-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
}
.resources-play,
.resources-jump {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 0;
  border-radius: 10px;
  font: inherit;
  font-weight: 600;
}
.resources-play svg,
.resources-jump svg {
  flex-shrink: 0;
}
.resources-play {
  cursor: pointer;
  padding: 9px 12px;
}
.resources-play-feature {
  background: #b7f1c9;
  color: #083820;
}
.resources-play-feature:hover {
  background: #d3f9de;
}
.resources-feature-time {
  margin-left: 2px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.resources-jump:hover {
  text-decoration: underline;
}
.resources-tutorials {
  margin-top: clamp(28px, 5vw, 50px);
  scroll-margin-top: 96px;
}
.resources-tutorials h2 {
  margin-bottom: 16px;
  font-size: clamp(21px, 2.7vw, 27px);
}
.resources-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.resources-card {
  display: grid;
  grid-template-columns: clamp(72px, 11vw, 108px) minmax(0, 1fr);
  align-items: center;
  gap: clamp(10px, 2.4vw, 20px);
  padding: clamp(10px, 2vw, 18px);
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--card);
  box-shadow: var(--shadow);
}
.resources-card img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 10px;
  background: var(--navy-950);
}
.resources-card h3 {
  font-size: clamp(16px, 2vw, 19px);
}
.resources-card p {
  margin: 6px 0 10px;
  color: var(--muted);
}
.resources-play-tutorial {
  background: var(--blue-soft);
  color: var(--navy-700);
}
.resources-play-tutorial:hover {
  background: #d6e8ff;
}
.resources-duration {
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.resources :is(button, a, video):focus-visible {
  outline: 3px solid #3581e1;
  outline-offset: 3px;
}
.resources-feature :is(button, a):focus-visible {
  outline-color: #fff;
}
.resources-video {
  display: block;
  width: min(100%, calc((100dvh - 130px) * 9 / 16), 365px);
  aspect-ratio: 9 / 16;
  margin-inline: auto;
  border-radius: 12px;
  background: var(--navy-950);
}
@media (max-width: 580px) {
  .resources-feature {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .resources-feature-poster {
    display: none;
  }
}
</style>
