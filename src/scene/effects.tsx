import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

/** Passes d'image, à part : un téléphone, qui ne s'en sert pas, ne les télécharge pas. */
export default function Effects({ quality }: { quality: number }) {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {quality === 0 ? <></> : <N8AO aoRadius={0.9} distanceFalloff={0.8} intensity={2.1} quality="medium" halfRes />}
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.5} luminanceSmoothing={0.2} radius={0.62} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
  )
}
