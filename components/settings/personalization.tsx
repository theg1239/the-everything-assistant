'use client'

import { useMemo } from 'react'
import { Music, Palette } from 'lucide-react'
import { usePreferenceEditor } from '@/hooks/use-preferences'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import type { BackgroundType } from '@/components/backgrounds/custom-background'
import dynamic from 'next/dynamic'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
const Aurora = dynamic(() => import('@/components/backgrounds/aurora'), {
  ssr: false,
  loading: () => null,
})

const Beams = dynamic(() => import('@/components/backgrounds/beams'), {
  ssr: false,
  loading: () => null,
})

const Dither = dynamic(() => import('@/components/backgrounds/dither'), {
  ssr: false,
  loading: () => null,
})

const FloatingLines = dynamic(() => import('@/components/backgrounds/floating-lines'), {
  ssr: false,
  loading: () => null,
})

const ColorBands = dynamic(() => import('@/components/backgrounds/color-bands'), {
  ssr: false,
  loading: () => null,
})

const TerminalPreview = dynamic(() => import('@/components/backgrounds/terminal'), {
  ssr: false,
  loading: () => null,
})

const GridPreview = dynamic(() => import('@/components/backgrounds/grid'), {
  ssr: false,
  loading: () => null,
})

type SelectableBackgroundType = Exclude<BackgroundType, 'null'>

const BACKGROUND_TYPE_VALUES = [
  'aurora',
  'beams',
  'dither',
  'floating-lines',
  'terminal',
  'grid',
  'color-bands',
  'gradient',
  'solid',
] as const satisfies readonly SelectableBackgroundType[]

const isSelectableBackgroundType = (
  value: BackgroundType | string | undefined | null
): value is SelectableBackgroundType =>
  !!value && (BACKGROUND_TYPE_VALUES as readonly string[]).includes(value)

const BackgroundPreview = ({ type }: { type: BackgroundType }) => {
  const beamsComponent = useMemo(
    () => (
      <Beams
        beamWidth={3}
        beamHeight={150}
        beamNumber={6}
        lightColor="#60a5fa"
        speed={0.3}
        noiseIntensity={0.4}
        scale={1.2}
        rotation={30}
      />
    ),
    []
  )
  const floatingLinesComponent = useMemo(
    () => (
      <FloatingLines
        lineCount={[10, 8, 6]}
        lineDistance={[6, 5, 4]}
        animationSpeed={0.45}
        interactive={false}
        parallax={false}
        bendStrength={0}
      />
    ),
    []
  )
  const colorBandsComponent = useMemo(
    () => (
      <ColorBands
        colors={['#22d3ee', '#3b82f6', '#a855f7', '#f97316']}
        transparent
        rotation={28}
        speed={0.3}
        autoRotate={10}
        scale={1.1}
        frequency={1}
        warpStrength={1.2}
        mouseInfluence={0}
        parallax={0}
        noise={0.05}
      />
    ),
    []
  )
  const terminalComponent = useMemo(
    () => (
      <TerminalPreview
        scale={1}
        gridMul={[2, 1]}
        digitSize={1.4}
        timeScale={0.3}
        scanlineIntensity={0.25}
        glitchAmount={0.85}
        flickerAmount={0.35}
        noiseAmp={0.45}
        chromaticAberration={0.001}
        dither={0.35}
        curvature={0.1}
        tint="#2fd4c8"
        mouseReact={false}
        brightness={0.9}
        backgroundColor="#030712"
        overlayOpacity={0.45}
      />
    ),
    []
  )
  const gridComponent = useMemo(
    () => (
      <GridPreview
        className="absolute inset-0"
        lineThickness={1.1}
        linesColor="#2dd4ff"
        scanColor="#f472b6"
        scanOpacity={0.45}
        gridScale={0.12}
        lineStyle="dashed"
        lineJitter={0.08}
        scanDirection="pingpong"
        noiseIntensity={0.02}
        scanGlow={0.6}
        scanSoftness={2}
        scanPhaseTaper={0.85}
        scanDuration={2.5}
        scanDelay={2.5}
        enablePost={false}
      />
    ),
    []
  )

  switch (type) {
    case 'aurora':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          <Aurora
            colorStops={['#5227FF', '#7cff67', '#5227FF']}
            amplitude={1.2}
            blend={0.6}
            speed={0.8}
          />
        </div>
      )
    case 'beams':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          {beamsComponent}
        </div>
      )
    case 'floating-lines':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          {floatingLinesComponent}
        </div>
      )
    case 'dither':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          <Dither
            waveSpeed={0.05}
            waveFrequency={3}
            waveAmplitude={0.3}
            waveColor={[0.4, 0.6, 0.8]}
            colorNum={4}
            pixelSize={2}
            disableAnimation={false}
            enableMouseInteraction={false}
            mouseRadius={1}
          />
        </div>
      )
    case 'color-bands':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          {colorBandsComponent}
        </div>
      )
    case 'grid':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          {gridComponent}
        </div>
      )
    case 'terminal':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden bg-black">
          {terminalComponent}
        </div>
      )
    case 'gradient':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden">
          <div className="w-full h-full bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460]" />
        </div>
      )
    case 'solid':
      return (
        <div className="relative w-full h-16 rounded-md overflow-hidden">
          <div className="w-full h-full bg-[#0a0a0a]" />
        </div>
      )
    default:
      return <div className="w-full h-16 rounded-md bg-muted/50" />
  }
}

export default function PersonalizationSettings() {
  const { preferences, save, disabled: loadingPreferences, error } = usePreferenceEditor()
  const config = preferences?.backgroundConfig
  const backgroundConfig = {
    type: isSelectableBackgroundType(config?.type) ? config.type : 'aurora',
    enabled: config?.enabled ?? false,
  }
  const miniPlayerEnabled = useMiniPlayerStore(state => state.enabled)
  const setMiniPlayerEnabled = useMiniPlayerStore(state => state.setEnabled)
  const handleMiniPlayerToggle = (enabled: boolean) => {
    setMiniPlayerEnabled(enabled)
    toast.success(enabled ? 'Mini player enabled' : 'Mini player disabled')
  }

  const backgroundOptions: Array<{
    type: SelectableBackgroundType
    name: string
    description: string
  }> = [
    {
      type: 'aurora',
      name: 'aurora',
      description: 'animated aurora borealis effect with flowing colors',
    },
    {
      type: 'beams',
      name: 'light beams',
      description: 'dynamic light beams with subtle animations',
    },
    {
      type: 'dither',
      name: 'dither',
      description: 'retro dithered waves with pixel art aesthetics',
    },
    {
      type: 'floating-lines',
      name: 'floating lines',
      description: 'high-energy neon lines with parallax and bend effects',
    },
    {
      type: 'terminal',
      name: 'faulty terminal',
      description: 'retro CRT matrix with scanlines and glitches',
    },
    {
      type: 'grid',
      name: 'reactive grid',
      description: '3D neon scanning grid with motion parallax',
    },
    {
      type: 'color-bands',
      name: 'color bands',
      description: 'shimmering ribbon gradients with warp and parallax',
    },
    {
      type: 'gradient',
      name: 'gradient',
      description: 'smooth color gradient background',
    },
    {
      type: 'solid',
      name: 'lights out',
      description: 'what it says',
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg md:text-xl font-semibold mb-4">personalization</h3>
        {error && <p role="alert">{error.message}</p>}

        <div className="space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3 mb-4">
              <Music className="w-5 h-5 text-primary" />
              <h4 className="font-semibold text-base">mini player</h4>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
              <div className="space-y-0.5">
                <Label htmlFor="mini-player-enabled" className="text-sm md:text-base">
                  enable mini player
                </Label>
                <p className="text-xs md:text-sm text-muted-foreground">
                  show the floating music player bubble for YouTube playback
                </p>
              </div>
              <Switch
                id="mini-player-enabled"
                checked={miniPlayerEnabled}
                onCheckedChange={handleMiniPlayerToggle}
                className="flex-shrink-0"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-3 mb-4">
              <Palette className="w-5 h-5 text-primary" />
              <h4 className="font-semibold text-base">custom backgrounds</h4>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
              <div className="space-y-0.5">
                <Label htmlFor="background-enabled" className="text-sm md:text-base">
                  enable custom backgrounds
                </Label>
                <p className="text-xs md:text-sm text-muted-foreground">
                  show animated background effects throughout the app
                </p>
              </div>
              <Switch
                id="background-enabled"
                checked={backgroundConfig.enabled}
                onCheckedChange={enabled => save({ backgroundConfig: { enabled } })}
                disabled={loadingPreferences}
                className="flex-shrink-0"
              />
            </div>

            {backgroundConfig.enabled && (
              <div className="space-y-3">
                <Label className="text-sm font-medium">background style</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {backgroundOptions.map(option => (
                    <button
                      key={option.type}
                      onClick={() => save({ backgroundConfig: { type: option.type } })}
                      disabled={loadingPreferences}
                      className={cn(
                        'relative p-4 rounded-lg border-2 text-left transition-all duration-200',
                        'hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20',
                        backgroundConfig.type === option.type
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:bg-muted/50'
                      )}
                    >
                      <div className="mb-3 border border-border/50 rounded-md overflow-hidden">
                        <BackgroundPreview type={option.type} />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h5 className="font-medium text-sm">{option.name}</h5>
                          {backgroundConfig.type === option.type && (
                            <div className="w-2 h-2 rounded-full bg-primary" />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
