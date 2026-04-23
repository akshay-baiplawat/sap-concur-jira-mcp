import { promises as fs } from "fs";
import { join } from "path";
import { homedir } from "os";
import { spawn } from "child_process";
import { StoredCookie, CookieStorage } from "../models/types.js";
import { logger } from "../utils/logger.js";

export class AuthManager {
  private cookieFile: string;
  private cookieDir: string;
  private apiToken: string;
  private authType: "api_token" | "cookies";
  private readonly COOKIE_EXPIRY_HOURS = 12; // Re-auth if cookies older than 12 hours
  private jiraDomain: string;
  private sapAuthAccount: string;

  constructor(apiToken: string | undefined, cookieDir: string | undefined) {
    if (apiToken) {
      this.authType = "api_token";
      this.apiToken = apiToken;
      this.cookieFile = "";
      this.cookieDir = "";
    } else {
      this.authType = "cookies";
      this.apiToken = "";
      if (!cookieDir) {
        // Use a fixed location in user's home directory
        // This ensures cookies are shared across different npx runs
        // ~/.concur-mcp/cookies/
        cookieDir = join(homedir(), ".concur-mcp", "cookies", "concur-jira");
      }

      this.cookieDir = cookieDir;
      // Use standardized filename jira_cookies.json
      this.cookieFile = join(cookieDir, "jira_cookies.json");
    }

    // Get Jira domain and SAP auth account from environment
    this.jiraDomain = process.env.JIRA_DOMAIN || "jira.concur.com";
    this.sapAuthAccount = process.env.SAP_AUTH_ACCOUNT || "";
  }

  getAuthType(): "api_token" | "cookies" {
    return this.authType;
  }

  getApiToken(): string {
    return this.apiToken;
  }

  /**
   * Get the directory where cookies are stored
   * @returns Cookie storage directory path
   */
  getCookieDir(): string {
    return this.cookieDir;
  }

  /**
   * Check if stored cookies are expired
   */
  async areCookiesExpired(): Promise<boolean> {
    try {
      const data = await fs.readFile(this.cookieFile, "utf8");
      const cookieStorage: CookieStorage = JSON.parse(data);

      const now = Date.now();
      const cookieAge = now - cookieStorage.timestamp;
      const maxAge = this.COOKIE_EXPIRY_HOURS * 60 * 60 * 1000;

      const expired = cookieAge > maxAge;
      if (expired) {
        const ageHours = Math.round(cookieAge / (60 * 60 * 1000));
        logger.info(`Cookies are ${ageHours} hours old (max: ${this.COOKIE_EXPIRY_HOURS}h), need refresh`);
      }
      return expired;
    } catch (error) {
      logger.debug("Could not check cookie expiry, assuming expired");
      return true; // If we can't read the file, consider cookies expired
    }
  }

  /**
   * Trigger SAP authentication using sap-auth-mcp via command line
   * This spawns a process to run the authentication flow
   */
  async triggerSapAuth(): Promise<boolean> {
    logger.info("Auto-triggering SAP authentication...");

    const sapAuthScript = join(homedir(), "SAPDevelop", "sap-auth-mcp", "dist", "cli.js");
    const entryUrl = `https://${this.jiraDomain}/`;

    return new Promise((resolve) => {
      try {
        // Try to use the CLI script if it exists
        const args = ["--entry-url", entryUrl, "--store-path", this.cookieDir];
        if (this.sapAuthAccount) {
          args.push("--account", this.sapAuthAccount);
        }

        logger.info(`Running: node ${sapAuthScript} ${args.join(" ")}`);

        const child = spawn("node", [sapAuthScript, ...args], {
          stdio: ["pipe", "pipe", "pipe"],
          env: { ...process.env, SAP_AUTH_ACCOUNT: this.sapAuthAccount }
        });

        let stdout = "";
        let stderr = "";

        child.stdout?.on("data", (data) => {
          stdout += data.toString();
          logger.debug(`sap-auth stdout: ${data}`);
        });

        child.stderr?.on("data", (data) => {
          stderr += data.toString();
          logger.debug(`sap-auth stderr: ${data}`);
        });

        child.on("close", (code) => {
          if (code === 0) {
            logger.info("SAP authentication completed successfully");
            resolve(true);
          } else {
            logger.error(`SAP authentication failed with code ${code}: ${stderr}`);
            resolve(false);
          }
        });

        child.on("error", (error) => {
          logger.error(`Failed to spawn sap-auth: ${error.message}`);
          resolve(false);
        });

        // Timeout after 60 seconds
        setTimeout(() => {
          child.kill();
          logger.error("SAP authentication timed out");
          resolve(false);
        }, 60000);
      } catch (error) {
        logger.error(`Failed to trigger SAP auth: ${error}`);
        resolve(false);
      }
    });
  }

  /**
   * Load cookies from storage, auto-refreshing if expired
   */
  async getCookies(): Promise<StoredCookie[] | null> {
    try {
      // Check if cookies are expired and need refresh
      const expired = await this.areCookiesExpired();
      if (expired) {
        logger.info("Cookies expired, attempting auto-refresh...");
        const authSuccess = await this.triggerSapAuth();
        if (!authSuccess) {
          logger.warn("Auto-auth failed, returning null cookies");
          return null;
        }
      }

      logger.debug(`Attempting to read cookie file: ${this.cookieFile}`);
      const data = await fs.readFile(this.cookieFile, "utf8");
      logger.debug(`Cookie file read successful, size: ${data.length} bytes`);

      const cookieStorage: CookieStorage = JSON.parse(data);
      logger.info(
        `Loaded ${cookieStorage.cookies.length} cookies from storage`,
      );
      return cookieStorage.cookies;
    } catch (error) {
      if ((error as any).code === "ENOENT") {
        logger.debug("No existing cookie file found, attempting auth...");
        const authSuccess = await this.triggerSapAuth();
        if (authSuccess) {
          // Try loading cookies again after auth
          try {
            const data = await fs.readFile(this.cookieFile, "utf8");
            const cookieStorage: CookieStorage = JSON.parse(data);
            return cookieStorage.cookies;
          } catch (retryError) {
            logger.error("Failed to load cookies after auth:", retryError);
            return null;
          }
        }
        return null;
      }
      logger.error("Failed to load cookies:", error);
      return null;
    }
  }
}
