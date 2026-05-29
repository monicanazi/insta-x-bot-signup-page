require("dotenv").config();

const Tokeninfo = require('../models/Tokeninfo');
const LongToken = require('../models/LongToken');
const Icebreaker = require('../models/Icebreaker');
const Signup = require('../models/Signup');
const Mainmode = require('../models/Mainmode');
const ProductavailabilityUrl = require('../models/ProductavailabilityUrl');
const OrderstatusUrl = require('../models/OrderstatusUrl');
const PersistentmenuUrl = require('../models/PersistentmenuUrl');
const ecommerceCredentialsService = require('../models/ecommerceCredentialsService');
const axios = require('axios');
const express = require('express');
const { json } = express;
const router = express.Router();
const https = require('https');
const querystring = require('querystring');
const multer = require('multer');
const cors = require('cors');
const upload = multer({ dest: "uploads/" });
const crypto = require('crypto');
const InstaxBotSystemMenu = require('../models/InstaxBotSystemMenu');
const MessengerToken = require('../models/MessengerToken');

router.use(cors({
  origin: '*'
}));

const OpenAI = require('openai');
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const openai = new OpenAI({
  apiKey: OPENAI_API_KEY
});

const config = require("../services/config");

// Helper to send error response page and notify opener
const sendErrorHtml = (res, errorMsg) => {
  res.send(`
    <html>
      <head>
        <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
      </head>
      <body>
        <script>
          // Notify opener immediately if present
          if (window.opener) {
            try {
              window.opener.postMessage({ type: 'instagramConnectionFailed', error: ${JSON.stringify(errorMsg)} }, '*');
            } catch (e) {
              console.error(e);
            }
          }

          Swal.fire({
            title: 'Connection Failed',
            text: ${JSON.stringify(errorMsg)},
            icon: 'error',
            confirmButtonText: 'Back to Setup',
            timer: 5000,
            timerProgressBar: true,
            didClose: () => {
              if (window.opener) {
                window.close();
              }
              window.location.href = '/embed';
            },
          });
        </script>
      </body>
    </html>
  `);
};

// Facebook OAuth callback route
router.get('/auth/facebook/callback', async (req, res) => {
  console.log("\n=================== FACEBOOK OAUTH CALLBACK START ===================");
  console.log(`Time: ${new Date().toISOString()}`);
  console.log("Full Request URL:", req.originalUrl);
  console.log("Query Parameters:", JSON.stringify(req.query, null, 2));

  const authCode = req.query.code;
  const stateParam = req.query.state || '';
  const stateParts = stateParam.split(':');
  const tenantId = stateParts[0];
  const flowType = stateParts[1] || 'desktop';
  const sourceScreen = stateParts[2] || 'settings';

  if (req.query.error) {
    console.error("❌ OAuth Error from Facebook:", req.query.error);
    return sendErrorHtml(res, `Facebook OAuth Error: ${req.query.error_description || 'Invalid credentials.'}`);
  }

  if (!authCode) {
    console.error("❌ Authorization code missing in Facebook callback request!");
    return sendErrorHtml(res, 'Authorization code not found in request.');
  }

  try {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const redirectUri = `${protocol}://${host}/api/instagram_authroute/auth/facebook/callback`;

    console.log("Calculated Facebook Redirect URI for token exchange:", redirectUri);

    // Exchange code for short-lived user access token
    const tokenExchangeUrl = 'https://graph.facebook.com/v21.0/oauth/access_token';
    const tokenResponse = await axios.get(tokenExchangeUrl, {
      params: {
        client_id: process.env.APP_ID,
        client_secret: process.env.APP_SECRET,
        redirect_uri: redirectUri,
        code: authCode
      }
    });

    const accessToken = tokenResponse.data.access_token;
    console.log('✅ Facebook Short-lived access token received successfully.');

    // Exchange short-lived token for long-lived access token
    const longLivedUrl = 'https://graph.facebook.com/v21.0/oauth/access_token';
    const longLivedResponse = await axios.get(longLivedUrl, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: process.env.APP_ID,
        client_secret: process.env.APP_SECRET,
        fb_exchange_token: accessToken
      }
    });

    const longLivedToken = longLivedResponse.data.access_token;
    console.log('✅ Facebook Long-lived access token received successfully.');

    // Now, run setupMessenger (which queries Pages and saves the Page Access Tokens and also maps connected Instagram account)
    const setupResult = await setupMessenger(longLivedToken, tenantId);

    // Let's find any connected Instagram account page so we can save it in LongToken
    let instagramIdFound = null;
    const pagesResp = await axios.get('https://graph.facebook.com/v21.0/me/accounts', {
      params: {
        access_token: longLivedToken,
        fields: 'instagram_business_account'
      }
    });

    const pages = pagesResp.data?.data || [];
    for (const page of pages) {
      if (page.instagram_business_account?.id) {
        instagramIdFound = page.instagram_business_account.id;
        break;
      }
    }

    if (instagramIdFound) {
      const stringUserId = String(instagramIdFound);
      console.log('Found linked Instagram Business Account ID via Facebook:', stringUserId);

      // Clean up existing tokens and cache details
      await LongToken.deleteMany({ Instagramid: stringUserId });
      await LongToken.deleteMany({ tenentId: tenantId });
      const Profile = require('../models/Profile');
      await Profile.deleteMany({ recipientId: stringUserId });

      const longtoken = {
        userAccessToken: longLivedToken,
        Instagramid: stringUserId,
        tenentId: tenantId
      };
      const newtoken = new LongToken(longtoken);
      const savedToken = await newtoken.save();
      console.log('💾 Successfully saved longLivedToken for Instagram ID linked via Facebook.');

      try {
        console.log(`Fetching full Instagram profile details for Graph API v21.0...`);
        const profileResponse = await axios.get(`https://graph.instagram.com/v21.0/${stringUserId}`, {
          params: {
            fields: 'id,name,username,profile_picture_url,followers_count,follows_count,media_count,account_type',
            access_token: longLivedToken
          },
          timeout: 10000
        });

        const pData = profileResponse.data;
        if (pData) {
          await Profile.findOneAndUpdate(
            { recipientId: stringUserId },
            {
              $set: {
                recipientId: stringUserId,
                username: pData.username || 'Nil',
                name: pData.name || 'Nil',
                profile_picture_url: pData.profile_picture_url || null,
                followers_count: pData.followers_count || 0,
                follows_count: pData.follows_count || 0,
                media_count: pData.media_count || 0,
                account_type: pData.account_type || 'BUSINESS',
                profile_pic: pData.profile_picture_url || null,
                updatedAt: new Date()
              },
              $setOnInsert: {
                createdAt: new Date()
              }
            },
            { upsert: true, new: true }
          );
          console.log(`✅ Cached profile details for Instagram @${pData.username}`);
        }
      } catch (profileErr) {
        console.error('⚠️ Error fetching Instagram profile details during Facebook OAuth:', profileErr.message);
      }

      console.log("Setting up persistent menu and icebreakers...");
      setPersistentMenu(persistentMenuPayload, longLivedToken, stringUserId, tenantId);
      setIceBreakers(longLivedToken, stringUserId, tenantId);
    }

    res.send(`
      <html>
        <head>
          <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
        </head>
        <body>
          <script>
            if (window.opener) {
              try {
                window.opener.postMessage('facebookConnected', '*');
                console.log("Sent 'facebookConnected' message to parent window.");
              } catch (e) {
                console.error("Failed to post message to opener:", e);
              }
            }
            Swal.fire({
              title: 'Facebook Authorization Successful!',
              text: 'Redirecting you back to Insta X Bot...',
              icon: 'success',
              confirmButtonText: 'Go to Dashboard',
              timer: 2000,
              timerProgressBar: true,
              didClose: () => {
                if (window.opener) {
                  window.close();
                }
                window.location.href = '${sourceScreen === 'embed' ? '/dashboard' : '/dashboard/settings/instagram'}';
              },
            });
          </script>
        </body>
      </html>
    `);

  } catch (error) {
    console.error('❌ Unexpected error in Facebook callback route handler:', error.response?.data || error.message);
    sendErrorHtml(res, 'Unexpected server-side error during Facebook authorization: ' + (error.response?.data?.error?.message || error.message));
  } finally {
    console.log("=================== FACEBOOK OAUTH CALLBACK END ===================\n");
  }
});

// Instagram OAuth callback route
router.get('/auth/instagram/callback', async (req, res) => {
  console.log("\n=================== INSTAGRAM OAUTH CALLBACK START ===================");
  console.log(`Time: ${new Date().toISOString()}`);
  console.log("Full Request URL:", req.originalUrl);
  console.log("Request Headers:", JSON.stringify(req.headers, null, 2));
  console.log("Query Parameters:", JSON.stringify(req.query, null, 2));
  
  const authCode = req.query.code;
  const stateParam = req.query.state || '';
  const stateParts = stateParam.split(':');
  const tenantId = stateParts[0];
  const flowType = stateParts[1] || 'desktop';
  const sourceScreen = stateParts[2] || 'settings';
  
  console.log("Client ID:", config.clientId);
  console.log("Authorization Code:", authCode);
  console.log("Transferred Tenant ID (state):", tenantId);
  
  if (req.query.error) {
    console.error("❌ OAuth Error from Instagram:", req.query.error);
    console.error("Error Reason:", req.query.error_reason);
    console.error("Error Description:", req.query.error_description);
    return sendErrorHtml(res, `Instagram OAuth Error: ${req.query.error_description || 'Invalid credentials.'}`);
  }

  if (!authCode) {
    console.error("❌ Authorization code missing in callback request!");
    return sendErrorHtml(res, 'Authorization code not found in request.');
  }

  try {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const redirectUri = `${protocol}://${host}/api/instagram_authroute/auth/instagram/callback`;
    
    console.log("Calculated Redirect URI for token exchange:", redirectUri);

    const postData = querystring.stringify({
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code: authCode
    });

    console.log("POST Body for short-lived token exchange:", postData);

    const options = {
      hostname: 'api.instagram.com',
      path: '/oauth/access_token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    console.log("Sending POST to api.instagram.com/oauth/access_token...");
    const request = https.request(options, (response) => {
      let data = '';

      console.log(`Response received from Meta token exchange. Status Code: ${response.statusCode}`);
      console.log("Response Headers:", JSON.stringify(response.headers, null, 2));

      response.on('data', (chunk) => {
        data += chunk;
      });

      response.on('end', async () => {
        try {
          console.log("Meta token exchange raw body response:", data);
          
          if (response.statusCode === 200) {
            const tokenResponse = JSON.parse(data);
            const accessToken = tokenResponse.access_token;
            console.log('✅ Short-lived access token received successfully.');
            console.log('User ID from tokenResponse:', tokenResponse.user_id);
            
            console.log('Exchanging short-lived access token for long-lived access token...');
            let longLivedToken = await getLongLivedAccessToken(accessToken);
            
            // If the long-lived token exchange failed, fallback to shortLivedAccessToken.
            if (typeof longLivedToken === 'object' && longLivedToken.success === false) {
              console.warn('⚠️ Long-lived token exchange failed. Falling back to short-lived token:', longLivedToken.error);
              longLivedToken = accessToken;
            }

            // Validate the long-lived access token
            if (!longLivedToken || typeof longLivedToken !== 'string') {
              console.error('❌ Error: longLivedToken is invalid or missing');
              return sendErrorHtml(res, 'Failed to obtain a valid Instagram access token.');
            }

            console.log('Long-lived access token verified successfully.');

            let useriddata = null;
            try {
              console.log('Fetching user ID details from /me endpoint...');
              useriddata = await getInstagramUserIdInformation(longLivedToken);
              console.log('User details from /me:', JSON.stringify(useriddata, null, 2));
            } catch (err) {
              console.warn('⚠️ Failed to fetch user ID info from /me, relying on tokenResponse.user_id:', err.message);
            }
            
            const user_id = (useriddata && (useriddata.id || useriddata.user_id)) || tokenResponse.user_id;
            
            if (user_id && (typeof user_id === 'string' || typeof user_id === 'number')) {
              const stringUserId = String(user_id);
              console.log("Normalized Instagram User ID:", stringUserId);
              const tenentId = tenantId;

              if (!tenentId) {
                console.error('❌ Error: tenantId is missing in authorization state');
                return sendErrorHtml(res, 'Session/tenant identifier was missing during authentication.');
              }

              console.log(`Starting DB token update for tenant: ${tenentId}`);
              
              // Session isolation: remove this Instagram account from any other tenants to ensure it's only connected to this one.
              const oldAccountTokens = await LongToken.deleteMany({ Instagramid: stringUserId });
              console.log(`🗑️ Isolated session: deleted ${oldAccountTokens.deletedCount} old tokens for this Instagram account from other tenants.`);
              
              // Delete old tokens for the current tenant and cached profiles to ensure a fresh session
              const currentTenantTokens = await LongToken.deleteMany({ tenentId: tenentId });
              console.log(`🗑️ Deleted ${currentTenantTokens.deletedCount} old tokens for current tenant: ${tenentId}`);
              
              const Profile = require('../models/Profile');
              const oldProfiles = await Profile.deleteMany({ recipientId: stringUserId });
              console.log(`🗑️ Deleted ${oldProfiles.deletedCount} cached profile records for Instagram ID: ${stringUserId}`);
              
              const longtoken = {
                userAccessToken: longLivedToken,
                Instagramid: stringUserId,
                tenentId: tenentId
              };
              const newtoken = new LongToken(longtoken);
              const savedToken = await newtoken.save();
              console.log('💾 Successfully saved new longLivedToken in DB. ID:', savedToken._id);

              try {
                console.log(`Fetching full Instagram profile details for Graph API v21.0...`);
                const profileResponse = await axios.get(`https://graph.instagram.com/v21.0/me`, {
                  params: {
                    fields: 'id,name,username,profile_picture_url,followers_count,follows_count,media_count,account_type',
                    access_token: longLivedToken
                  },
                  timeout: 10000
                });

                console.log("Profile details received from Graph API:", JSON.stringify(profileResponse.data, null, 2));

                if (profileResponse.data) {
                  const pData = profileResponse.data;
                  
                  // Check whether it is a Business account
                  if (pData.account_type !== 'BUSINESS') {
                    console.error('❌ Validation Failed: Account is not an Instagram Business account. Type:', pData.account_type);
                    // Remove newly saved token since it's not valid
                    await LongToken.deleteOne({ _id: savedToken._id });
                    console.log('🗑️ Deleted invalid token from DB due to non-Business account type.');
                    return sendErrorHtml(res, 'This Instagram account is not a Business account.');
                  }

                  console.log("Account type validated successfully as BUSINESS.");

                  const cachedProfile = await Profile.findOneAndUpdate(
                    { recipientId: stringUserId },
                    {
                      $set: {
                        recipientId: stringUserId,
                        username: pData.username || 'Nil',
                        name: pData.name || 'Nil',
                        profile_picture_url: pData.profile_picture_url || null,
                        followers_count: pData.followers_count || 0,
                        follows_count: pData.follows_count || 0,
                        media_count: pData.media_count || 0,
                        account_type: pData.account_type || 'BUSINESS',
                        profile_pic: pData.profile_picture_url || null,
                        updatedAt: new Date()
                      },
                      $setOnInsert: {
                        createdAt: new Date()
                      }
                    },
                    { upsert: true, new: true }
                  );
                  console.log(`✅ Cached profile details in database for @${pData.username}`);
                } else {
                  throw new Error('No profile data returned from Meta.');
                }
              } catch (profileErr) {
                console.error('⚠️ Error: Failed to fetch profile details during authentication:', profileErr.response?.data || profileErr.message);
                // Clean up the invalid token
                await LongToken.deleteOne({ _id: savedToken._id });
                console.log('🗑️ Cleaned up invalid token from DB due to profile fetch failure.');
                return sendErrorHtml(res, 'Failed to verify Instagram profile details. Please ensure it is a Business account.');
              }

              try {
                console.log("Sending success HTML page to popup. Sending window.postMessage back to parent window...");
                res.send(`
                  <html>
                    <head>
                      <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
                    </head>
                    <body>
                      <script>
                        console.log("Callback page loaded in popup. window.opener is:", !!window.opener);
                        // Notify opener immediately if present
                        if (window.opener) {
                          try {
                            window.opener.postMessage('instagramConnected', '*');
                            console.log("Sent 'instagramConnected' message to parent window.");
                          } catch (e) {
                            console.error("Failed to post message to opener:", e);
                          }
                        } else {
                          console.warn("window.opener is null! Cannot post success message.");
                        }

                        Swal.fire({
                          title: 'Instagram Authorization Successful!',
                          text: 'Redirecting you back to Insta X Bot...',
                          icon: 'success',
                          confirmButtonText: 'Go to Dashboard',
                          timer: 2000,
                          timerProgressBar: true,
                          didClose: () => {
                            if (window.opener) {
                              window.close();
                            }
                             window.location.href = '${sourceScreen === 'embed' ? '/dashboard' : '/dashboard/settings/instagram'}';
                          },
                        });
                      </script>
                    </body>
                  </html>
                `);

                console.log("Setting up persistent menu and icebreakers...");
                setPersistentMenu(persistentMenuPayload, longLivedToken, user_id, tenentId);
                setIceBreakers(longLivedToken, user_id, tenentId);

                setupMessenger(longLivedToken, tenentId)
                .then(result => {
                  if (result.success) {
                    console.log('[Messenger] ✅ Messenger setup successful:', result.results);
                  } else {
                    console.warn('[Messenger] ⚠️ Messenger setup failed (non-fatal):', result.error);
                  }
                })
                .catch(err => {
                  console.error('[Messenger] ❌ Unexpected error in setupMessenger:', err.message);
                });

              } catch (error) {
                console.error('⚠️ Error setting up persistent menu/icebreakers:', error.response?.data || error.message);
              }
            }
            else {
              console.error('❌ Error: Normalized user_id is missing or invalid.');
              sendErrorHtml(res, 'Failed to retrieve Instagram user ID details.');
            }

          } else {
            console.error('❌ Error: Token exchange request failed response code:', response.statusCode);
            console.error('Raw error payload:', data);
            sendErrorHtml(res, 'Failed to obtain access token from Instagram authorization endpoint.');
          }
        } catch (innerError) {
          console.error('❌ Unexpected error processing callback payload:', innerError);
          sendErrorHtml(res, 'Error processing authorization response: ' + innerError.message);
        } finally {
          console.log("=================== INSTAGRAM OAUTH CALLBACK END ===================\n");
        }
      });
    });

    request.on('error', (e) => {
      console.error('❌ Network error exchanging authorization code:', e.message);
      sendErrorHtml(res, 'Network error during Instagram authorization token exchange.');
      console.log("=================== INSTAGRAM OAUTH CALLBACK END ===================\n");
    });

    request.write(postData);
    request.end();

  } catch (error) {
    console.error('❌ Unexpected error in callback route handler:', error);
    sendErrorHtml(res, 'Unexpected server-side error during Instagram authorization.');
    console.log("=================== INSTAGRAM OAUTH CALLBACK END ===================\n");
  }
});

async function getLongLivedAccessToken(shortLivedAccessToken) {
  console.log('Starting long-lived token exchange. Short token first 10 chars:', shortLivedAccessToken.substring(0, 10));
  console.log("CLIENT_ID from .env:", process.env.CLIENT_ID);
  try {
    const exchangeUrl = `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${process.env.CLIENT_SECRET}&access_token=${shortLivedAccessToken}`;
    console.log("Exchanging token via Meta Graph URL:", exchangeUrl.replace(shortLivedAccessToken, "TOKEN_REDACTED").replace(process.env.CLIENT_SECRET, "SECRET_REDACTED"));
    
    const response = await axios.get(exchangeUrl);
    const longLivedToken = response.data.access_token;

    console.log('✅ Long-lived access token exchanged successfully.');
    return longLivedToken;
  } catch (error) {
    console.error('❌ Error obtaining long-lived token:', error.response ? error.response.data : error.message);
    return {
      success: false,
      error: error.response ? error.response.data : error.message
    };
  }
}


module.exports = {
  port: process.env.PORT || 80,
};


// Data deletion request handler
router.post('/auth/instagram/data_deletion', (req, res) => {
  console.log("app secret", config.clientSecret)
  console.log('Deletion request received:', req.body);
  const { signed_request: signedRequest } = req.body;
  const secret = config.clientSecret;

  if (!signedRequest) {
    return res.status(400).send('Missing signed request');
  }

  const data = parseSignedRequest(signedRequest, secret);
  if (!data) {
    return res.status(400).send('Invalid signed request');
  }

  const userId = data.user_id;

  console.log(`Starting data deletion for user: ${userId}`);

  const confirmationCode = 'abc123';
  const host = req.get('host');
  const statusUrl = `https://${host}/api/instagram_authroute/auth/instagram/data_deletion?id=${confirmationCode}`;

  res.json({
    url: statusUrl,
    confirmation_code: confirmationCode
  });
});

// Function to parse and verify the signed_request
function parseSignedRequest(signedRequest, appSecret) {
  const [encodedSig, payload] = signedRequest.split('.');

  const sig = Buffer.from(encodedSig, 'base64');
  const data = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));

  if (data.algorithm && data.algorithm.toUpperCase() !== 'HMAC-SHA256') {
    console.error('Unknown algorithm: ' + data.algorithm);
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', appSecret)
    .update(payload)
    .digest();

  if (!crypto.timingSafeEqual(sig, expectedSig)) {
    console.log('Received sig:', sig);
    console.log('Expected sig:', expectedSig);
    console.error('Bad Signed JSON signature!');
    return null;
  }

  return data;
}

// Function to base64 decode a string
function base64UrlDecode(str) {
  return Buffer.from(str, 'base64').toString('utf8');
}


// Instagram Deauthorization callback handler
router.post('/auth/instagram/deauthorize', upload.none(), (req, res) => {
  console.log('Headers:', req.headers);

  console.log('Deauthorize request received:', req.body);
  const { 'signed_request': signedRequest } = req.body;
  const secret = config.clientSecret;

  if (!signedRequest) {
    return res.status(400).send('Missing signed request');
  }

  const [encodedSig, payload] = signedRequest.split('.');

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/={1,2}$/, '');

  if (encodedSig !== expectedSig) {
    return res.status(400).send('Invalid signature');
  }

  const data = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));

  const userId = data.user_id;
  console.log(`Deauthorization for user: ${userId}`);

  res.sendStatus(200);
});

async function getInstagramUserIdInformation(userAccessToken) {
  const accessToken = userAccessToken;
  try {
    const response = await axios.get(`https://graph.instagram.com/v23.0/me`, {
      params: {
        fields: 'id,name,username',
        access_token: accessToken
      }
    });

    if (response.data) {
      console.log('User Profile:', response.data);
      return response.data
    } else {
      console.log('Response data is undefined.');
    }
  } catch (error) {
    if (error.response) {
      console.error('Error fetching user profile:', error.response.status, error.response.data);
    } else {
      console.error('Error fetching user profile:', error.message);
    }
  }
};


async function getInstagramUserProfileInformation(senderId, tenentId) {
  const IGSID = senderId;
  let userAccessToken;
  console.log('sender:', IGSID);
  const latestToken = await LongToken.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);
  if (latestToken) {
    console.log('Latest token retrieved for Profile_infoemation:', latestToken);
    userAccessToken = latestToken.userAccessToken;
  }
  const accessToken = userAccessToken;
  try {
    const response = await axios.get(`https://graph.instagram.com/v23.0/${IGSID}`, {
      params: {
        fields: 'id,name,username',
        access_token: accessToken
      }
    });

    if (response.data) {
      console.log('User Profile:', response.data);
      return response.data
    } else {
      console.log('Response data is undefined.');
    }
  } catch (error) {
    if (error.response) {
      console.error('Error fetching user profile:', error.response.status, error.response.data);
    } else {
      console.error('Error fetching user profile:', error.message);
    }
  }
};

//Instagram's user Profile information
async function getUserProfileInformation(senderId, tenentId) {
  const IGSID = senderId;
  let userAccessToken;
  console.log('sender:', IGSID);
  const latestToken = await LongToken.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);
  if (latestToken) {
    console.log('Latest token retrieved for Profile_infoemation:', latestToken);
    userAccessToken = latestToken.userAccessToken;
  }
  const accessToken = userAccessToken;
  try {
    const response = await axios.get(`https://graph.instagram.com/v23.0/${IGSID}`, {
      params: {
        fields: 'name,username,profile_pic',
        access_token: accessToken
      }
    });

    if (response.data) {
      console.log('User Profile:', response.data);
      return response.data
    } else {
      console.log('Response data is undefined.');
    }
  } catch (error) {
    if (error.response) {
      console.error('Error fetching user profile:', error.response.status, error.response.data);
    } else {
      console.error('Error fetching user profile:', error.message);
    }
  }
};

// Parse application/json. Verify that callback came from Facebook
router.use(json({ verify: verifyRequestSignature }));

// Verify that the callback came from Facebook.
function verifyRequestSignature(req, res, buf) {
  const signature = req.headers["x-hub-signature"];

  if (!signature) {
    console.warn(`Couldn't find "x-hub-signature" in headers.`);
  } else {
    const elements = signature.split("=");
    const signatureHash = elements[1];
    const expectedHash = crypto
      .createHmac("sha1", config.appSecret)
      .update(buf)
      .digest("hex");
    if (signatureHash != expectedHash) {
      throw new Error(
        "Couldn't validate the request signature. Confirm your App Secret."
      );
    }
  }
}

let persistentMenuPayload = null;

async function setupPersistentMenu(tenentId, userAccessToken, recipientID) {
  let persistentMenuPayload = null;

  try {
    const signupdata = await Signup.findOne({ tenentId: tenentId }).sort({ createdAt: -1 }).limit(1);

    if (signupdata) {
      const username = signupdata.name;

      // Fetch saved system menu data
      let savedSystemMenu = null;
      try {
        savedSystemMenu = await InstaxBotSystemMenu.findOne({ tenentId: tenentId })
          .sort({ createdAt: -1 })
          .limit(1);
        console.log("Saved system menu data:", savedSystemMenu);
      } catch (error) {
        console.error("Error fetching saved system menu:", error);
      }

      // Fetch current mainmode
      const latestMainMode = await Mainmode.findOne({ tenentId })
        .sort({ createdAt: -1 });

      const currentMainMode = latestMainMode?.mainmode || 'offline';
      console.log("mainmode:", currentMainMode);

      // Only use saved system menu data if available
      if (savedSystemMenu && savedSystemMenu.payloads && savedSystemMenu.payloads.length > 0) {
        console.log("Using saved system menu configuration with mode consideration");

        const callToActions = [];

        // Process saved payloads
        for (const item of savedSystemMenu.payloads) {
          if (item.type === 'payload') {
            callToActions.push({
              type: "postback",
              title: item.title,
              payload: item.value
            });
          } else if (item.type === 'web-url') {
            callToActions.push({
              type: "web_url",
              title: item.title,
              url: item.value,
              webview_height_ratio: "full"
            });
          }
        }

        // Consider main mode with saved menu
        if (currentMainMode === "online") {
          // In online mode, filter out Human Agent and Chatbot options
          const filteredCallToActions = callToActions.filter(action =>
            action.payload !== "HUMAN_AGENT" && action.payload !== "AI_ASSISTANT"
          );

          persistentMenuPayload = {
            platform: "instagram",
            persistent_menu: [
              {
                composer_input_disabled: false,
                locale: "default",
                call_to_actions: filteredCallToActions
              }
            ]
          };
        } else {
          // In offline mode, use all saved menu items
          persistentMenuPayload = {
            platform: "instagram",
            persistent_menu: [
              {
                composer_input_disabled: false,
                locale: "default",
                call_to_actions: callToActions
              }
            ]
          };
        }
      } else {
        console.log("No saved system menu found, persistent menu will not be created");
        persistentMenuPayload = null;
      }

      console.log('Final Instagram persistentMenuPayload:', JSON.stringify(persistentMenuPayload, null, 2));
    } else {
      console.log("No signup data found for tenentId:", tenentId);
      persistentMenuPayload = null;
    }

  } catch (error) {
    console.error("Error setting up persistent menu:", error);
    persistentMenuPayload = null;
  }

  return persistentMenuPayload;
}

// ─── Facebook Messenger Setup ────────────────────────────────────────────────

async function setupMessenger(userAccessToken, tenentId) {
  console.log('\n[Messenger] Starting Messenger setup for tenant:', tenentId);

  try {
    // 1. Fetch all FB Pages this user manages
    const pagesResp = await axios.get(
      'https://graph.facebook.com/v21.0/me/accounts',
      {
        params: {
          access_token: userAccessToken,
          fields: 'id,name,access_token,instagram_business_account'
        }
      }
    );

    const pages = pagesResp.data?.data || [];
    console.log(`[Messenger] Found ${pages.length} Facebook Page(s).`);

    if (pages.length === 0) {
      console.warn('[Messenger] No Facebook Pages found for this user.');
      return { success: false, error: 'No Facebook Pages found.' };
    }

    const results = [];

    for (const page of pages) {
      console.log(`[Messenger] Processing page: ${page.name} (${page.id})`);

      try {
        // 2. Subscribe the page to Messenger webhook events
        const subResp = await axios.post(
          `https://graph.facebook.com/v21.0/${page.id}/subscribed_apps`,
          {
            subscribed_fields: [
              'messages',
              'messaging_postbacks',
              'messaging_optins',
              'messaging_referrals',
              'message_reads',
              'message_deliveries'
            ].join(',')
          },
          {
            headers: {
              Authorization: `Bearer ${page.access_token}`,
              'Content-Type': 'application/json'
            }
          }
        );
        console.log(`[Messenger] Subscribed page ${page.id}:`, subResp.data);

        // 3. Upsert MessengerToken in DB
        const igAccountId =
          page.instagram_business_account?.id || null;

        await MessengerToken.findOneAndUpdate(
          { tenentId, pageId: page.id },
          {
            $set: {
              tenentId,
              pageId: page.id,
              pageName: page.name,
              pageAccessToken: page.access_token,
              instagramAccountId: igAccountId,
              isActive: true,
              updatedAt: new Date()
            },
            $setOnInsert: {
              createdAt: new Date()
            }
          },
          { upsert: true, new: true }
        );

        console.log(
          `[Messenger] ✅ Saved MessengerToken for page: ${page.name}`
        );
        results.push({ pageId: page.id, pageName: page.name, success: true });
      } catch (pageErr) {
        console.error(
          `[Messenger] ❌ Error processing page ${page.id}:`,
          pageErr.response?.data || pageErr.message
        );
        results.push({
          pageId: page.id,
          pageName: page.name,
          success: false,
          error: pageErr.response?.data || pageErr.message
        });
      }
    }

    console.log('[Messenger] Setup complete. Results:', results);
    return { success: true, results };
  } catch (error) {
    console.error(
      '[Messenger] ❌ Fatal error in setupMessenger:',
      error.response?.data || error.message
    );
    return {
      success: false,
      error: error.response?.data || error.message
    };
  }
}


async function setPersistentMenu(persistentMenuPayload, userAccessToken, recipientID, tenentId) {
  try {
    // Get the persistent menu payload from setupPersistentMenu
    persistentMenuPayload = await setupPersistentMenu(tenentId, userAccessToken, recipientID);

    console.log('Instagram ID received:', recipientID);
    console.log('User Access Token received:', userAccessToken);
    console.log('Tenant ID received:', tenentId);
    console.log('Instagram persistentMenuPayload:', JSON.stringify(persistentMenuPayload, null, 2));

    // If no saved menu exists, don't create persistent menu
    if (!persistentMenuPayload || !persistentMenuPayload.persistent_menu) {
      console.log('No saved system menu found - skipping persistent menu creation');
      return {
        success: false,
        error: 'No saved system menu configuration found'
      };
    }

    // Validate that we have at least one menu action
    if (!persistentMenuPayload.persistent_menu[0] ||
      !persistentMenuPayload.persistent_menu[0].call_to_actions ||
      persistentMenuPayload.persistent_menu[0].call_to_actions.length === 0) {
      console.error('No menu actions found in persistent menu payload');
      return {
        success: false,
        error: 'No menu actions configured'
      };
    }

    const url = `https://graph.instagram.com/v23.0/${recipientID}/messenger_profile`;

    // Post persistent menu data to Instagram API
    const response = await axios.post(url, persistentMenuPayload, {
      headers: {
        'Authorization': `Bearer ${userAccessToken}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Persistent menu successfully created:', response.data);

    return {
      success: true,
      data: response.data,
      menuPayload: persistentMenuPayload
    };

  } catch (error) {
    console.error('Error creating persistent menu:', error.response ? error.response.data : error.message);

    return {
      success: false,
      error: error.response ? error.response.data : error.message,
      menuPayload: persistentMenuPayload
    };
  }
}

const getQuestions = async (tenantId) => {
  try {
    const result = await Icebreaker.find({ tenentId: tenantId }, 'questions');
    console.log("result", result);
    if (result.length > 0) {
      const allQuestions = result.map(item => item.questions).flat();

      const iceBreakersPayload = {
        platform: "instagram",
        ice_breakers: [
          {
            locale: "default",
            call_to_actions: allQuestions.map((question, index) => ({
              question: question,
              payload: `QUESTION_${index + 1}`
            }))
          }
        ]
      };

      console.log(JSON.stringify(iceBreakersPayload, null, 2));
      return iceBreakersPayload;
    } else {
      console.log('No questions found for this tenant.');
      return null;
    }
  } catch (error) {
    console.error("Error fetching questions:", error);
    throw error;
  }
};

async function setIceBreakers(userAccessToken, recipientID, tenentId) {
  const iceBreakersPayload = await getQuestions(tenentId);
  console.log('iceBreakersPayload:', iceBreakersPayload);
  console.log('Instagram ID received iceBreakers:', recipientID);
  console.log('User Access Token received iceBreakers:', userAccessToken);

  const url = `https://graph.instagram.com/v23.0/${recipientID}/messenger_profile`;

  try {
    const response = await axios.post(url, iceBreakersPayload, {
      headers: {
        'Authorization': `Bearer ${userAccessToken}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('Ice breakers successfully created:', response.data);

    return {
      success: true,
      data: response.data
    };
  } catch (error) {
    console.error('Error creating ice breakers:', error.response ? error.response.data : error.message);
    return {
      success: false,
      error: error.response ? error.response.data : error.message
    };
  }
}

module.exports = router;
