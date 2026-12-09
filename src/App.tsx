import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FailureInfo,
  GameHUDSnapshot,
  LevelResult,
  PlayerSettings,
  SaveData,
  ScreenState,
} from './types/game';
import { saveManager } from './core/SaveManager';
import { audioManager } from './core/AudioManager';
import { GameEngine } from './core/GameEngine';
import { MainMenu } from './components/MainMenu';
import { LevelSelector } from './components/LevelSelector';
import { GameHUD } from './components/GameHUD';
import { MicrometerPanel } from './components/MicrometerPanel';
import {
  CreditsModal,
  FailureOverlay,
  FinalVictoryOverlay,
  InstructionsModal,
  PauseOverlay,
  ResultsDashboardModal,
  SettingsModal,
  VictoryOverlay,
} from './components/Overlays';

type ModalType = 'instructions' | 'settings' | 'credits' | 'dashboard' | null;

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('MAIN_MENU');
  const [saveData, setSaveData] = useState<SaveData>(() => saveManager.getData());
  const [activeLevelId, setActiveLevelId] = useState<number>(1);
  const [hud, setHud] = useState<GameHUDSnapshot | null>(null);
  const [victoryResult, setVictoryResult] = useState<LevelResult | null>(null);
  const [failureInfo, setFailureInfo] = useState<FailureInfo | null>(null);
  const [modal, setModal] = useState<ModalType>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  useEffect(() => {
    audioManager.applySettings(saveData.settings);
  }, [saveData.settings]);

  const refreshSave = useCallback(() => {
    setSaveData(saveManager.getData());
  }, []);

  const launchLevel = useCallback(
    (levelId: number) => {
      audioManager.unlock();
      audioManager.playUIClick();
      setActiveLevelId(levelId);
      setVictoryResult(null);
      setFailureInfo(null);
      setModal(null);
      setScreen('PLAYING');

      if (engineRef.current) {
        engineRef.current.startLevel(levelId, true, 0);
        refreshSave();
      }
    },
    [refreshSave]
  );

  const isInGameView =
    screen === 'PLAYING' ||
    screen === 'PAUSED' ||
    screen === 'VICTORY' ||
    screen === 'FINAL_VICTORY' ||
    screen === 'FAILURE';

  useEffect(() => {
    if (!isInGameView) {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      audioManager.stopAmbience();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return;

    const engine = new GameEngine(
      canvas,
      {
        onHUDUpdate: (snap) => setHud(snap),
        onLevelComplete: (res) => {
          setVictoryResult(res);
          setSaveData(saveManager.getData());
          setScreen(res.isFinalLevel ? 'FINAL_VICTORY' : 'VICTORY');
        },
        onLevelFail: (info) => {
          setFailureInfo(info);
          setScreen('FAILURE');
        },
      },
      saveManager.getSettings()
    );
    engineRef.current = engine;
    engine.startLevel(activeLevelId, true, 0);
    setSaveData(saveManager.getData());

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInGameView]);

  useEffect(() => {
    engineRef.current?.updateSettings(saveData.settings);
  }, [saveData.settings]);

  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.setPaused(screen === 'PAUSED' || modal !== null);
  }, [screen, modal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      if (modal !== null) {
        if (key === 'escape') setModal(null);
        return;
      }

      if (screen === 'PLAYING') {
        if (key === 'escape' || key === 'p') {
          e.preventDefault();
          audioManager.playUIClick();
          setScreen('PAUSED');
          return;
        }
        engineRef.current?.handleKeyDown(e);
      } else if (screen === 'PAUSED') {
        if (key === 'escape' || key === 'p') {
          e.preventDefault();
          audioManager.playUIClick();
          setScreen('PLAYING');
        }
      } else if (screen === 'FAILURE') {
        if (key === 'r' || e.code === 'Space' || key === 'enter') {
          e.preventDefault();
          setFailureInfo(null);
          setScreen('PLAYING');
          engineRef.current?.restartLevel(Boolean(failureInfo?.canResumeCheckpoint));
          refreshSave();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.handleKeyUp(e);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen, modal, failureInfo, refreshSave]);

  const handleUpdateSettings = (partial: Partial<PlayerSettings>) => {
    const updated = saveManager.updateSettings(partial);
    audioManager.applySettings(updated);
    setSaveData(saveManager.getData());
  };

  const handleToggleMute = () => {
    audioManager.unlock();
    handleUpdateSettings({ muted: !saveData.settings.muted });
  };

  const handleResetSave = () => {
    const fresh = saveManager.resetProgress();
    setSaveData(fresh);
  };

  const handleRestartLevel = (fromCheckpoint = false) => {
    audioManager.playUIClick();
    setFailureInfo(null);
    setVictoryResult(null);
    setScreen('PLAYING');
    engineRef.current?.restartLevel(fromCheckpoint);
    refreshSave();
  };

  const goMainMenu = () => {
    audioManager.playUIClick();
    setModal(null);
    setVictoryResult(null);
    setFailureInfo(null);
    setScreen('MAIN_MENU');
    refreshSave();
  };

  const goLevelSelect = () => {
    audioManager.playUIClick();
    setModal(null);
    setVictoryResult(null);
    setFailureInfo(null);
    setScreen('LEVEL_SELECT');
    refreshSave();
  };

  const openModal = (m: ModalType) => {
    audioManager.unlock();
    audioManager.playUIClick();
    setModal(m);
  };

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0B0E13] text-[#E6ECF2]">
      {screen === 'MAIN_MENU' && (
        <MainMenu
          saveData={saveData}
          hasProgress={saveManager.hasProgress()}
          onStartNew={() => launchLevel(1)}
          onContinue={() => launchLevel(saveData.lastPlayedLevel)}
          onOpenLevels={goLevelSelect}
          onOpenDashboard={() => openModal('dashboard')}
          onOpenInstructions={() => openModal('instructions')}
          onOpenSettings={() => openModal('settings')}
          onOpenCredits={() => openModal('credits')}
        />
      )}

      {screen === 'LEVEL_SELECT' && (
        <LevelSelector
          saveData={saveData}
          onSelectLevel={(id) => launchLevel(id)}
          onOpenDashboard={() => openModal('dashboard')}
          onBack={goMainMenu}
        />
      )}

      {isInGameView && (
        <div className="w-full h-full flex flex-col overflow-hidden bg-[#070A0E]">
          {hud && (
            <GameHUD
              hud={hud}
              muted={saveData.settings.muted}
              onToggleMute={handleToggleMute}
              onRestart={() => handleRestartLevel(hud.checkpointStageIndex > 0)}
              onPause={() => {
                audioManager.playUIClick();
                setScreen('PAUSED');
              }}
            />
          )}

          <main className="relative flex-1 min-h-0 w-full overflow-hidden">
            <canvas
              ref={canvasRef}
              onClick={(e) => {
                audioManager.unlock();
                engineRef.current?.handleCanvasClick(e.clientX, e.clientY);
              }}
              className="block w-full h-full cursor-pointer"
            />
          </main>

          {hud && (
            <MicrometerPanel
              hud={hud}
              onSelectMicrometer={(idx) => engineRef.current?.selectMicrometer(idx)}
              onAdjust={(delta, mode) => {
                audioManager.unlock();
                engineRef.current?.adjustSelectedMicrometer(delta, mode);
              }}
              onRatchetStep={(dir) => {
                audioManager.unlock();
                engineRef.current?.ratchetStepSelected(dir);
              }}
              onConfirmLock={() => {
                audioManager.unlock();
                engineRef.current?.confirmCalibration();
              }}
              onResetCalibration={() => engineRef.current?.resetSelectedCalibration()}
              onReleaseMarble={(slot) => {
                audioManager.unlock();
                engineRef.current?.releaseMarble(slot);
              }}
              onReleaseAll={() => {
                audioManager.unlock();
                engineRef.current?.releaseAllMarbles();
              }}
              onTogglePolarity={() => {
                audioManager.unlock();
                engineRef.current?.togglePolarity();
              }}
              onCycleMagneticStrength={() => {
                audioManager.unlock();
                engineRef.current?.cycleMagneticStrength();
              }}
              onToggleShield={(idx) => {
                audioManager.unlock();
                engineRef.current?.toggleShield(idx);
              }}
              onTransferEnergy={() => {
                audioManager.unlock();
                engineRef.current?.transferEnergy(hud.batteryA <= hud.batteryB ? 'B' : 'A');
              }}
              onEmergencyRecovery={() => {
                audioManager.unlock();
                engineRef.current?.triggerEmergencyRecovery();
              }}
              onDash={() => {
                audioManager.unlock();
                engineRef.current?.triggerDash();
              }}
            />
          )}
        </div>
      )}

      {screen === 'PAUSED' && hud && (
        <PauseOverlay
          levelId={hud.levelId}
          levelName={hud.levelName}
          onResume={() => {
            audioManager.playUIClick();
            setScreen('PLAYING');
          }}
          onRestart={() => handleRestartLevel(false)}
          onOpenLevels={goLevelSelect}
          onOpenSettings={() => setModal('settings')}
          onMainMenu={goMainMenu}
        />
      )}

      {screen === 'VICTORY' && victoryResult && (
        <VictoryOverlay
          result={victoryResult}
          onNextLevel={() => launchLevel(Math.min(7, victoryResult.levelId + 1))}
          onReplay={() => launchLevel(victoryResult.levelId)}
          onLevelSelect={goLevelSelect}
          onMainMenu={goMainMenu}
        />
      )}

      {screen === 'FINAL_VICTORY' && victoryResult && (
        <FinalVictoryOverlay
          result={victoryResult}
          onReplayFinal={() => launchLevel(7)}
          onLevelSelect={goLevelSelect}
          onMainMenu={goMainMenu}
        />
      )}

      {screen === 'FAILURE' && failureInfo && (
        <FailureOverlay
          info={failureInfo}
          onRetryCheckpoint={() => handleRestartLevel(true)}
          onRestartFull={() => handleRestartLevel(false)}
          onLevelSelect={goLevelSelect}
        />
      )}

      {modal === 'dashboard' && (
        <ResultsDashboardModal
          saveData={saveData}
          onReplayLevel={(id) => launchLevel(id)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'instructions' && <InstructionsModal onClose={() => setModal(null)} />}
      {modal === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          onUpdate={handleUpdateSettings}
          onResetSave={handleResetSave}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'credits' && <CreditsModal onClose={() => setModal(null)} />}
    </div>
  );
}
